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
/// Minimum eay-core version required by this eay-workspace release (live streaming with tools, and
/// sessions stored without duplicates; an older core cannot read sessions saved by a newer one).
/// Older gateways (e.g. OpenNotchi bundling an old eay-core on port 20129) trigger an automatic
/// sidecar replace/fallback so both apps can coexist without killing each other.
const MIN_CORE_VERSION: (u32, u32, u32) = (0, 19, 0);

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

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CoreProbe {
    Free,
    Compatible,
    IncompatibleEayGateway,
    OtherService,
}

/// Probes `http://127.0.0.1:<port>/gateway/health` with the Tauri WebView origin to distinguish:
/// - Free port
/// - Compatible eay-core (allows `tauri://localhost` and `version >= MIN_CORE_VERSION`)
/// - Older or CORS-restricted eay-core/eay-gateway (e.g. OpenNotchi's bundled eay-core 0.10.0)
/// - Unrelated local service
fn probe_core_port(port: u16) -> CoreProbe {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(500)) else {
        return CoreProbe::Free;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(1500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));

    let origin = if cfg!(windows) {
        "http://tauri.localhost"
    } else {
        "tauri://localhost"
    };
    let req = format!(
        "GET /gateway/health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nOrigin: {origin}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(req.as_bytes()).is_err() {
        return CoreProbe::OtherService;
    }

    let mut buf = Vec::with_capacity(2048);
    let _ = stream.read_to_end(&mut buf);
    let resp = String::from_utf8_lossy(&buf);
    let Some((headers_raw, body)) = resp.split_once("\r\n\r\n") else {
        return CoreProbe::OtherService;
    };
    let mut lines = headers_raw.lines();
    let status_line = lines.next().unwrap_or("");
    let header_lines: Vec<&str> = lines.collect();

    if status_line.contains(" 403 ")
        && (body.contains("--console-origin")
            || body.contains("tauri://localhost")
            || body.contains("tauri.localhost"))
    {
        return CoreProbe::IncompatibleEayGateway;
    }

    if !status_line.contains(" 200 ") {
        return CoreProbe::OtherService;
    }

    let is_eay = extract_json_string_field(body, "status") == Some("ok")
        && (extract_json_string_field(body, "version").is_some()
            || extract_json_string_field(body, "service").is_some_and(|s| s.contains("eay"))
            || body.contains("eay-gateway")
            || body.contains("eay-core"));
    if !is_eay {
        return CoreProbe::OtherService;
    }

    let allows_tauri_origin = header_lines.iter().any(|line| {
        let lower = line.to_ascii_lowercase();
        lower.starts_with("access-control-allow-origin:")
            && (lower.contains("tauri://localhost")
                || lower.contains("tauri.localhost")
                || lower.contains('*'))
    });
    if !allows_tauri_origin {
        return CoreProbe::IncompatibleEayGateway;
    }

    if let Some(ver) = extract_json_string_field(body, "version").and_then(parse_semver) {
        if ver < MIN_CORE_VERSION {
            return CoreProbe::IncompatibleEayGateway;
        }
    }

    CoreProbe::Compatible
}

fn is_compatible_core_running(port: u16) -> bool {
    probe_core_port(port) == CoreProbe::Compatible
}

/// Gracefully stops an older/CORS-restricted `eay-gateway` / `eay-core` process listening on `port`
/// so we can replace it in-place with our bundled `eay-core` (sharing `~/.eay-gateway` and port
/// `20129` transparently with other local apps like OpenNotchi). Never touches non-eay processes.
fn stop_incompatible_eay_gateway(port: u16) -> bool {
    #[cfg(unix)]
    {
        use std::process::Command;
        let out = Command::new("lsof")
            .args(["-ti", &format!("tcp:{port}"), "-sTCP:LISTEN"])
            .output();
        let Ok(out) = out else {
            return false;
        };
        let pids: Vec<String> = String::from_utf8_lossy(&out.stdout)
            .lines()
            .map(str::trim)
            .filter(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()))
            .map(String::from)
            .collect();
        if pids.is_empty() {
            return false;
        }
        let mut killed_any = false;
        for pid in &pids {
            let comm = Command::new("ps")
                .args(["-p", pid, "-o", "comm="])
                .output()
                .ok()
                .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_ascii_lowercase())
                .unwrap_or_default();
            if comm.contains("eay-gateway") || comm.contains("eay-core") {
                eprintln!("[eay-workspace] replacing older/incompatible {comm} (pid {pid}) on port {port}");
                let _ = Command::new("kill").args(["-TERM", pid]).status();
                killed_any = true;
            }
        }
        if !killed_any {
            return false;
        }
        for _ in 0..20 {
            std::thread::sleep(Duration::from_millis(100));
            if !is_core_listening(port) {
                return true;
            }
        }
        !is_core_listening(port)
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let ps_cmd = format!(
            "$pids = @(Get-NetTCPConnection -LocalPort {port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique); foreach ($p in $pids) {{ $proc = Get-Process -Id $p -ErrorAction SilentlyContinue; if ($proc -and ($proc.ProcessName -like '*eay-gateway*' -or $proc.ProcessName -like '*eay-core*')) {{ Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }} }}"
        );
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_cmd])
            .creation_flags(CREATE_NO_WINDOW)
            .status();
        for _ in 0..25 {
            std::thread::sleep(Duration::from_millis(100));
            if !is_core_listening(port) {
                return true;
            }
        }
        // Fallback for older/restricted PowerShell environments: check netstat + taskkill only for eay-core/eay-gateway.
        if let Ok(out) = Command::new("netstat")
            .args(["-ano", "-p", "TCP"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let needle = format!(":{port}");
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                if !line.contains(&needle) || !line.to_ascii_uppercase().contains("LISTENING") {
                    continue;
                }
                if let Some(pid) = line.split_whitespace().last().filter(|s| s.chars().all(|c| c.is_ascii_digit())) {
                    if let Ok(tl) = Command::new("tasklist")
                        .args(["/FI", &format!("PID eq {pid}"), "/FO", "CSV", "/NH"])
                        .creation_flags(CREATE_NO_WINDOW)
                        .output()
                    {
                        let info = String::from_utf8_lossy(&tl.stdout).to_ascii_lowercase();
                        if info.contains("eay-core") || info.contains("eay-gateway") {
                            let _ = Command::new("taskkill")
                                .args(["/F", "/PID", pid])
                                .creation_flags(CREATE_NO_WINDOW)
                                .status();
                        }
                    }
                }
            }
        }
        for _ in 0..15 {
            std::thread::sleep(Duration::from_millis(100));
            if !is_core_listening(port) {
                return true;
            }
        }
        !is_core_listening(port)
    }
}

fn fallback_data_dir() -> Option<String> {
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())?;
    Some(std::path::PathBuf::from(home).join(".eay-gateway-workspace").to_string_lossy().into_owned())
}

/// Decides which port to connect to or spawn on:
/// - `(None, port)` => a compatible eay-core is already running on `port`
/// - `(Some(child), port)` => spawned our bundled eay-core on `port`
fn spawn_eay_core(app: &tauri::AppHandle) -> (Option<CommandChild>, u16) {
    let mut use_isolated_data_dir = false;
    let target_port = match probe_core_port(DEFAULT_CORE_PORT) {
        CoreProbe::Free => DEFAULT_CORE_PORT,
        CoreProbe::Compatible => return (None, DEFAULT_CORE_PORT),
        CoreProbe::IncompatibleEayGateway => {
            if stop_incompatible_eay_gateway(DEFAULT_CORE_PORT) {
                DEFAULT_CORE_PORT
            } else {
                // Could not replace the older gateway on 20129; use a fallback port with its own
                // data dir so `gateway.lock` does not prevent our sidecar from booting.
                use_isolated_data_dir = true;
                let mut chosen = None;
                for port in FALLBACK_PORT_START..=FALLBACK_PORT_END {
                    match probe_core_port(port) {
                        CoreProbe::Compatible => return (None, port),
                        CoreProbe::Free => {
                            chosen = Some(port);
                            break;
                        }
                        _ => continue,
                    }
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
            }
        }
        CoreProbe::OtherService => {
            // A slow/hung eay-core.exe (e.g. lingering right after a Windows auto-update) can look
            // like OtherService if its health probe timed out. Try stopping it only if the owning
            // process is actually eay-core/eay-gateway; otherwise pick an isolated fallback port.
            if stop_incompatible_eay_gateway(DEFAULT_CORE_PORT) {
                DEFAULT_CORE_PORT
            } else {
                eprintln!(
                    "[eay-workspace] port {DEFAULT_CORE_PORT} is occupied by another service; selecting an isolated fallback port"
                );
                use_isolated_data_dir = true;
                let mut chosen = None;
                for port in FALLBACK_PORT_START..=FALLBACK_PORT_END {
                    match probe_core_port(port) {
                        CoreProbe::Compatible => return (None, port),
                        CoreProbe::Free => {
                            chosen = Some(port);
                            break;
                        }
                        _ => continue,
                    }
                }
                match chosen {
                    Some(p) => p,
                    None => {
                        let msg = format!(
                            "ports {DEFAULT_CORE_PORT}..={FALLBACK_PORT_END} are all occupied"
                        );
                        eprintln!("[eay-workspace] {msg}");
                        if let Ok(mut e) = app.state::<CoreSidecarState>().last_error.lock() {
                            *e = Some(msg);
                        }
                        return (None, DEFAULT_CORE_PORT);
                    }
                }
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
    let mut args = vec![
        "--host".to_string(),
        "127.0.0.1".to_string(),
        "--port".to_string(),
        port_str,
        "--console-origin".to_string(),
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:1420,http://127.0.0.1:1420,tauri://localhost,http://tauri.localhost,https://tauri.localhost".to_string(),
    ];
    if use_isolated_data_dir {
        if let Some(dir) = fallback_data_dir() {
            args.push("--data-dir".to_string());
            args.push(dir);
        }
    }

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
                            let msg = if payload.code == Some(3) {
                                "eay-core exited (code: 3 — gateway.lock is held by another eay-core instance)".to_string()
                            } else {
                                format!(
                                    "eay-core exited (code: {:?}, signal: {:?})",
                                    payload.code, payload.signal
                                )
                            };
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
fn stop_local_core(state: tauri::State<'_, CoreSidecarState>) {
    if let Ok(mut guard) = state.child.lock() {
        if let Some(child) = guard.take() {
            let _ = child.kill();
        }
    }
    if let Ok(mut managed) = state.managed_by_app.lock() {
        *managed = false;
    }
    let port = state.active_port.lock().map(|v| *v).unwrap_or(DEFAULT_CORE_PORT);
    let _ = stop_incompatible_eay_gateway(port);
    if port != DEFAULT_CORE_PORT {
        let _ = stop_incompatible_eay_gateway(DEFAULT_CORE_PORT);
    }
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

#[tauri::command]
fn set_app_zoom(window: tauri::WebviewWindow, factor: f64) -> Result<f64, String> {
    let clamped = factor.clamp(0.75, 1.5);
    window.set_zoom(clamped).map_err(|e| e.to_string())?;
    Ok(clamped)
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
            stop_local_core,
            restart_local_core,
            set_app_zoom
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
