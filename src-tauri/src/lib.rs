mod backup;
mod db;
mod pomodoro;
mod settings;
mod tray;
mod window;

use tauri::Manager;
use tauri_plugin_global_shortcut::ShortcutState;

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

pub fn run() {
    let mut context = tauri::generate_context!();
    separate_dev_from_prod(context.config_mut());

    tauri::Builder::default()
        // Single instance must be registered before every other plugin, so a second
        // launch exits before it can open the database or check for updates.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            window::show(app);
        }))
        .plugin(backup::restore_plugin())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(db::DB_URL, db::migrations())
                .build(),
        )
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .arg(window::AUTOSTART_ARG)
                .build(),
        )
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        window::show(app);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            backup::backup_database,
            backup::restore_database,
            settings::get_settings,
            settings::set_autostart,
            settings::set_shortcut,
            settings::set_theme,
            window::set_show_on_next_start,
        ])
        .on_window_event(window::hide_on_close)
        .setup(|app| {
            let app = app.handle();
            let database = app.path().app_config_dir()?.join(db::DB_FILE);
            let pool = tauri::async_runtime::block_on(db::open(&database))?;
            settings::init(app, pool)?;
            tray::create(app)?;
            pomodoro::start(app.clone());
            window::show_on_start(app);
            Ok(())
        })
        .run(context)
        .expect("error while running tauri application");
}
