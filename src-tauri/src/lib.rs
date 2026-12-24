mod core_install;
mod local_core;

use local_core::{CoreUpdate, Host, LocalCore};
use tauri::ipc::Channel;

// `(async)` keeps these off the main thread: they wait for processes and the network.

/// Connects to the shared core, starting it when it is installed. The frontend calls this only
/// while it uses a local gateway URL; a remote gateway needs nothing on this computer.
#[tauri::command(async)]
fn ensure_local_core() -> Result<LocalCore, String> {
    Ok(local_core::ensure(&Host::this_computer()?))
}

#[tauri::command(async)]
fn restart_local_core() -> Result<LocalCore, String> {
    local_core::restart(&Host::this_computer()?)
}

#[tauri::command(async)]
fn update_local_core() -> Result<LocalCore, String> {
    local_core::update(&Host::this_computer()?)
}

/// The latest eay-core release, when it is newer than the installed one. Only looks.
#[tauri::command]
async fn check_local_core_update() -> Result<Option<CoreUpdate>, String> {
    let host = Host::this_computer()?;
    let latest = core_install::latest_version(core_install::RELEASES).await?;
    tauri::async_runtime::spawn_blocking(move || local_core::newer(&host, latest))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn local_core_start_at_login(enable: Option<bool>) -> Result<Option<bool>, String> {
    local_core::start_at_login(&Host::this_computer()?, enable)
}

/// The install button. `progress` gets the download percentage.
#[tauri::command]
async fn install_local_core(
    start_at_login: bool,
    progress: Channel<u8>,
) -> Result<LocalCore, String> {
    let host = Host::this_computer()?;
    core_install::install(
        &core_install::shared_path(&host.home),
        core_install::RELEASES,
        core_install::RELEASE_KEY,
        |percent| {
            let _ = progress.send(percent);
        },
    )
    .await?;
    tauri::async_runtime::spawn_blocking(move || {
        // Also starts it, so `ensure` finds it running.
        let login = if start_at_login {
            local_core::start_at_login(&host, Some(true)).err()
        } else {
            None
        };
        let mut core = local_core::ensure(&host);
        core.error =
            core.error.or(login
                .map(|e| format!("eay-core is installed, but it will not start at login: {e}")));
        core
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_local_env_admin_token() -> Option<String> {
    std::env::var("EAY_GATEWAY_ADMIN_TOKEN")
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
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
        .setup(|_| {
            local_core::keep_alive();
            Ok(())
        });

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .invoke_handler(tauri::generate_handler![
            ensure_local_core,
            restart_local_core,
            update_local_core,
            check_local_core_update,
            install_local_core,
            local_core_start_at_login,
            get_local_env_admin_token,
            set_app_zoom
        ])
        .run(tauri::generate_context!())
        .expect("error while running EAY Workspace");
}
