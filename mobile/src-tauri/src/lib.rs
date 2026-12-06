mod nav;

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Written by Bridge.kt and read on every navigation, so a changed address counts at once.
            let address = app.path().app_data_dir()?.join("address.txt");
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .on_navigation(move |url| {
                    let saved = std::fs::read_to_string(&address).ok();
                    nav::allowed(url.scheme(), url.host_str().unwrap_or(""), url.port(), saved.as_deref().map(str::trim))
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not start Clicker");
}
