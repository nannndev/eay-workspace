use serde::Serialize;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Manager, RunEvent};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

const DEFAULT_CORE_PORT: u16 = 20129;
const FALLBACK_PORT_START: u16 = 20130;
const FALLBACK_PORT_END: u16 = 20139;
/// Minimum eay-core version required by this eay-workspace release. Older gateways (e.g. OpenNotchi
/// bundling eay-core 0.10.0 on port 20129) trigger an automatic sidecar fallback to a free port so
/// both apps can coexist without killing each other.
const MIN_CORE_VERSION: (u32, u32, u32) = (0, 14, 0);

struct CoreSidecarState {
    child: Mutex<Option<CommandChild>>,
    managed_by_app: Mutex<bool>,
    active_port: Mutex<u16>,
    last_error: Mutex<Option<String>>,
}

#[derive(Serialize)]
struct DesktopAppInfo {
    name: &'static str,
    version: &'static str,
    os: &'static str,
    arch: &'static str,
    core_managed: bool,
    core_port: u16,
    core_url: String,
    core_error: Option<String>,
}

fn is_core_listening(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok()
}

fn parse_semver(raw: &str) -> Option<(u32, u32, u32)> {
    let cleaned = raw.trim().trim_start_matches('v').split('-').next()?;
    let mut parts = cleaned.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next()?.parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some((major, minor, patch))
}

fn extract_json_string_field<'a>(body: &'a str, key: &str) -> Option<&'a str> {
    let needle = format!("\"{key}\"");
    let idx = body.find(&needle)?;
    let rest = &body[idx + needle.len()..];
    let colon = rest.find(':')?;
    let after_colon = rest[colon + 1..].trim_start();
    let after_quote = after_colon.strip_prefix('"')?;
    let end = after_quote.find('"')?;
    Some(&after_quote[..end])
}

/// Probes `http://127.0.0.1:<port>/gateway/health` with the Tauri WebView origin to confirm an
/// already-running gateway is actually a compatible eay-core instance that allows this app's origin.
fn is_compatible_core_running(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(250)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(400)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(300)));

    let req = format!(
        "GET /gateway/health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nOrigin: tauri://localhost\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }

    let mut buf = Vec::with_capacity(2048);
    let _ = stream.read_to_end(&mut buf);
    let resp = String::from_utf8_lossy(&buf);
    let Some((headers_raw, body)) = resp.split_once("\r\n\r\n") else {
        return false;
    };
    let mut lines = headers_raw.lines();
    let status_line = lines.next().unwrap_or("");
    if !status_line.contains(" 200 ") {
        return false;
    }
    let allows_tauri_origin = lines.any(|line| {
        let lower = line.to_ascii_lowercase();
        lower.starts_with("access-control-allow-origin:")
            && (lower.contains("tauri://localhost") || lower.contains('*'))
    });
    if !allows_tauri_origin {
        return false;
    }
    if extract_json_string_field(body, "status") != Some("ok") {
        return false;
    }
    if let Some(ver) = extract_json_string_field(body, "version").and_then(parse_semver) {
        if ver < MIN_CORE_VERSION {
            return false;
        }
    }
    true
}

/// Decides which port to connect to or spawn on:
/// - `Ok(None, port)` => a compatible eay-core is already running on `port`
/// - `Ok(Some(child), port)` => spawned our bundled eay-core on `port`
fn spawn_eay_core(app: &tauri::AppHandle) -> (Option<CommandChild>, u16) {
    let target_port = if !is_core_listening(DEFAULT_CORE_PORT) {
        DEFAULT_CORE_PORT
    } else if is_compatible_core_running(DEFAULT_CORE_PORT) {
        return (None, DEFAULT_CORE_PORT);
    } else {
        eprintln!(
            "[eay-workspace] port {DEFAULT_CORE_PORT} is occupied by an older or incompatible service; selecting a fallback port"
        );
        let mut chosen = None;
        for port in FALLBACK_PORT_START..=FALLBACK_PORT_END {
            if is_core_listening(port) {
                if is_compatible_core_running(port) {
                    return (None, port);
                }
                continue;
            }
            chosen = Some(port);
            break;
        }
        match chosen {
            Some(p) => p,
            None => {
                let msg = format!(
                    "ports {DEFAULT_CORE_PORT}..={FALLBACK_PORT_END} are all occupied by incompatible services"
                );
                eprintln!("[eay-workspace] {msg}");
                if let Ok(mut e) = app.state::<CoreSidecarState>().last_error.lock() {
                    *e = Some(msg);
                }
                return (None, DEFAULT_CORE_PORT);
            }
        }
    };

    let sidecar = match app.shell().sidecar("eay-core") {
        Ok(cmd) => cmd,
        Err(err) => {
            let msg = format!("failed to locate bundled eay-core sidecar: {err}");
            eprintln!("[eay-workspace] {msg}");
            if let Ok(mut e) = app.state::<CoreSidecarState>().last_error.lock() {
                *e = Some(msg);
            }
            return (None, target_port);
        }
    };

    let port_str = target_port.to_string();
    let args = [
        "--host",
        "127.0.0.1",
        "--port",
        port_str.as_str(),
        "--console-origin",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:1420,http://127.0.0.1:1420,tauri://localhost,http://tauri.localhost,https://tauri.localhost",
    ];

    match sidecar
        .args(args)
        .env("EAY_GATEWAY_ADMIN_TOKEN", "")
        .env("EAY_GATEWAY_ADMIN_READ_TOKEN", "")
        .spawn()
    {
        Ok((mut rx, child)) => {
            eprintln!("[eay-workspace] started bundled eay-core on 127.0.0.1:{target_port}");
            // Keep stdout/stderr receiver alive on an async task so Windows pipes never close
            // and trigger a BrokenPipe panic (os error 232) inside eay-core.exe.
            let handle = app.clone();
            tauri::async_runtime::spawn(async move {
                while let Some(event) = rx.recv().await {
                    match event {
                        CommandEvent::Stderr(line) => {
                            let text = String::from_utf8_lossy(&line);
                            eprintln!("[eay-core] {}", text.trim_end());
                        }
                        CommandEvent::Stdout(line) => {
                            let text = String::from_utf8_lossy(&line);
                            eprintln!("[eay-core] {}", text.trim_end());
                        }
                        CommandEvent::Error(err) => {
                            eprintln!("[eay-core] process error: {err}");
                            if let Ok(mut e) = handle.state::<CoreSidecarState>().last_error.lock() {
                                *e = Some(err);
                            }
                        }
                        CommandEvent::Terminated(payload) => {
                            let msg = format!(
                                "eay-core exited (code: {:?}, signal: {:?})",
                                payload.code, payload.signal
                            );
                            eprintln!("[eay-workspace] {msg}");
                            if let Ok(mut guard) = handle.state::<CoreSidecarState>().child.lock() {
                                *guard = None;
                            }
                            if let Ok(mut managed) = handle.state::<CoreSidecarState>().managed_by_app.lock() {
                                *managed = false;
                            }
                            if payload.code.unwrap_or(0) != 0 {
                                if let Ok(mut e) =
                                    handle.state::<CoreSidecarState>().last_error.lock()
                                {
                                    *e = Some(msg);
                                }
                            }
                        }
                        _ => {}
                    }
                }
            });
            (Some(child), target_port)
        }
        Err(err) => {
            let msg = format!("failed to start bundled eay-core: {err}");
            eprintln!("[eay-workspace] {msg}");
            if let Ok(mut e) = app.state::<CoreSidecarState>().last_error.lock() {
                *e = Some(msg);
            }
            (None, target_port)
        }
    }
}

#[tauri::command]
fn get_desktop_app_info(state: tauri::State<'_, CoreSidecarState>) -> DesktopAppInfo {
    let core_managed = state.managed_by_app.lock().map(|v| *v).unwrap_or(false);
    let core_port = state.active_port.lock().map(|v| *v).unwrap_or(DEFAULT_CORE_PORT);
    let core_error = state.last_error.lock().ok().and_then(|v| v.clone());
    DesktopAppInfo {
        name: "EAY Workspace",
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        core_managed,
        core_port,
        core_url: format!("http://127.0.0.1:{core_port}"),
        core_error,
    }
}

#[tauri::command]
fn get_local_env_admin_token() -> Option<String> {
    std::env::var("EAY_GATEWAY_ADMIN_TOKEN")
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

#[tauri::command]
fn ensure_local_core_running(
    app: tauri::AppHandle,
    state: tauri::State<'_, CoreSidecarState>,
) -> DesktopAppInfo {
    let current_port = state.active_port.lock().map(|v| *v).unwrap_or(DEFAULT_CORE_PORT);
    if is_compatible_core_running(current_port) {
        return get_desktop_app_info(state);
    }

    let already_running = state.child.lock().map(|g| g.is_some()).unwrap_or(false);
    if already_running && is_core_listening(current_port) {
        return get_desktop_app_info(state);
    }

    if let Ok(mut e) = state.last_error.lock() {
        *e = None;
    }

    let (maybe_child, port) = spawn_eay_core(&app);
    if let Ok(mut p) = state.active_port.lock() {
        *p = port;
    }
    if let Some(child) = maybe_child {
        if let Ok(mut guard) = state.child.lock() {
            *guard = Some(child);
        }
        if let Ok(mut managed) = state.managed_by_app.lock() {
            *managed = true;
        }
    }

    get_desktop_app_info(state)
}

#[tauri::command]
fn restart_local_core(
    app: tauri::AppHandle,
    state: tauri::State<'_, CoreSidecarState>,
) -> DesktopAppInfo {
    if let Ok(mut guard) = state.child.lock() {
        if let Some(child) = guard.take() {
            let _ = child.kill();
            std::thread::sleep(Duration::from_millis(200));
        }
    }
    if let Ok(mut managed) = state.managed_by_app.lock() {
        *managed = false;
    }
    if let Ok(mut e) = state.last_error.lock() {
        *e = None;
    }

    let (maybe_child, port) = spawn_eay_core(&app);
    if let Ok(mut p) = state.active_port.lock() {
        *p = port;
    }
    if let Some(child) = maybe_child {
        if let Ok(mut guard) = state.child.lock() {
            *guard = Some(child);
        }
        if let Ok(mut managed) = state.managed_by_app.lock() {
            *managed = true;
        }
    }

    get_desktop_app_info(state)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_shell::init())
        .manage(CoreSidecarState {
            child: Mutex::new(None),
            managed_by_app: Mutex::new(false),
            active_port: Mutex::new(DEFAULT_CORE_PORT),
            last_error: Mutex::new(None),
        })
        .setup(|app| {
            let handle = app.handle().clone();
            let (maybe_child, port) = spawn_eay_core(&handle);
            let state = app.state::<CoreSidecarState>();
            if let Ok(mut p) = state.active_port.lock() {
                *p = port;
            }
            if let Some(child) = maybe_child {
                if let Ok(mut guard) = state.child.lock() {
                    *guard = Some(child);
                }
                if let Ok(mut managed) = state.managed_by_app.lock() {
                    *managed = true;
                }
            }
            Ok(())
        });

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    let app = builder
        .invoke_handler(tauri::generate_handler![
            get_desktop_app_info,
            get_local_env_admin_token,
            ensure_local_core_running,
            restart_local_core
        ])
        .build(tauri::generate_context!())
        .expect("error while building EAY Workspace");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::Exit | RunEvent::ExitRequested { .. }) {
            let state = app_handle.state::<CoreSidecarState>();
            if let Ok(mut guard) = state.child.lock() {
                if let Some(child) = guard.take() {
                    let _ = child.kill();
                }
            }
        }
    });
}
