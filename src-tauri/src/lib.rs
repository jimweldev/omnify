mod db;

#[cfg(desktop)]
fn focus_main_window(app: &tauri::AppHandle) {
    use tauri::Manager;

    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Gives debug builds (`tauri dev`) their own identifier. The app data folder and
/// the single-instance lock both come from it, so development never touches the
/// installed app's database and both can run at the same time.
fn separate_dev_from_prod(config: &mut tauri::Config) {
    if cfg!(debug_assertions) {
        config.identifier.push_str(".dev");
        for window in &mut config.app.windows {
            window.title.push_str(" (Dev)");
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut context = tauri::generate_context!();
    separate_dev_from_prod(context.config_mut());

    let mut builder = tauri::Builder::default();

    // Single instance must be registered before every other plugin, so a second
    // launch exits before it can open the database or check for updates.
    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                focus_main_window(app);
            }))
            .plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(db::DB_URL, db::migrations())
                .build(),
        )
        .run(context)
        .expect("error while running tauri application");
}
