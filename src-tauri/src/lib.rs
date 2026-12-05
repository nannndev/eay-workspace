use serde::Serialize;
use std::net::{SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Manager, RunEvent};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

const DEFAULT_CORE_PORT: u16 = 20129;

struct CoreSidecarState {
    child: Mutex<Option<CommandChild>>,
    managed_by_app: Mutex<bool>,
    last_error: Mutex<Option<String>>,
}

#[derive(Serialize)]
struct DesktopAppInfo {
    name: &'static str,
    version: &'static str,
    os: &'static str,
    arch: &'static str,
    core_managed: bool,
    core_error: Option<String>,
}

fn is_core_listening(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok()
}

fn spawn_eay_core(app: &tauri::AppHandle) -> Option<CommandChild> {
    if is_core_listening(DEFAULT_CORE_PORT) {
        return None;
    }

    let sidecar = match app.shell().sidecar("eay-core") {
        Ok(cmd) => cmd,
        Err(err) => {
            let msg = format!("failed to locate bundled eay-core sidecar: {err}");
            eprintln!("[eay-workspace] {msg}");
            if let Ok(mut e) = app.state::<CoreSidecarState>().last_error.lock() {
                *e = Some(msg);
            }
            return None;
        }
    };

    let args = [
        "--host",
        "127.0.0.1",
        "--port",
        "20129",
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
            eprintln!("[eay-workspace] started bundled eay-core on 127.0.0.1:{DEFAULT_CORE_PORT}");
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
            Some(child)
        }
        Err(err) => {
            let msg = format!("failed to start bundled eay-core: {err}");
            eprintln!("[eay-workspace] {msg}");
            if let Ok(mut e) = app.state::<CoreSidecarState>().last_error.lock() {
                *e = Some(msg);
            }
            None
        }
    }
}

#[tauri::command]
fn get_desktop_app_info(state: tauri::State<'_, CoreSidecarState>) -> DesktopAppInfo {
    let core_managed = state.managed_by_app.lock().map(|v| *v).unwrap_or(false);
    let core_error = state.last_error.lock().ok().and_then(|v| v.clone());
    DesktopAppInfo {
        name: "EAY Workspace",
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        core_managed,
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
    if is_core_listening(DEFAULT_CORE_PORT) {
        return get_desktop_app_info(state);
    }

    let already_running = state.child.lock().map(|g| g.is_some()).unwrap_or(false);
    if already_running {
        return get_desktop_app_info(state);
    }

    if let Ok(mut e) = state.last_error.lock() {
        *e = None;
    }

    if let Some(child) = spawn_eay_core(&app) {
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

    if let Some(child) = spawn_eay_core(&app) {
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
            last_error: Mutex::new(None),
        })
        .setup(|app| {
            let handle = app.handle().clone();
            if let Some(child) = spawn_eay_core(&handle) {
                let state = app.state::<CoreSidecarState>();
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
