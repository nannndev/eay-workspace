use serde::Serialize;

#[derive(Serialize)]
struct DesktopAppInfo {
    name: &'static str,
    version: &'static str,
    os: &'static str,
    arch: &'static str,
}

#[tauri::command]
fn get_desktop_app_info() -> DesktopAppInfo {
    DesktopAppInfo {
        name: "EAY Workspace",
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .invoke_handler(tauri::generate_handler![get_desktop_app_info])
        .run(tauri::generate_context!())
        .expect("error while running EAY Workspace");
}
