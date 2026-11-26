use serde::Serialize;
use std::net::{SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Manager, RunEvent};
use tauri_plugin_shell::process::CommandChild;
use tauri_plugin_shell::ShellExt;

const DEFAULT_CORE_PORT: u16 = 20129;

struct CoreSidecarState {
    child: Mutex<Option<CommandChild>>,
    managed_by_app: Mutex<bool>,
}

#[derive(Serialize)]
struct DesktopAppInfo {
    name: &'static str,
    version: &'static str,
    os: &'static str,
    arch: &'static str,
    core_managed: bool,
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
            eprintln!("[eay-workspace] failed to locate bundled eay-core sidecar: {err}");
            return None;
        }
    };

    let args = [
        "--port",
        "20129",
        "--console-origin",
        "http://localhost:3000,http://127.0.0.1:3000,tauri://localhost,http://tauri.localhost,https://tauri.localhost",
    ];

    match sidecar.args(args).spawn() {
        Ok((_rx, child)) => {
            eprintln!("[eay-workspace] started bundled eay-core on 127.0.0.1:{DEFAULT_CORE_PORT}");
            Some(child)
        }
        Err(err) => {
            eprintln!("[eay-workspace] failed to start bundled eay-core: {err}");
            None
        }
    }
}

#[tauri::command]
fn get_desktop_app_info(state: tauri::State<'_, CoreSidecarState>) -> DesktopAppInfo {
    let core_managed = state.managed_by_app.lock().map(|v| *v).unwrap_or(false);
    DesktopAppInfo {
        name: "EAY Workspace",
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        core_managed,
    }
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
        .invoke_handler(tauri::generate_handler![get_desktop_app_info])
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
