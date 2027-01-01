mod backup;
mod chime;
mod daily;
mod db;
mod engine;
mod family;
mod pomodoro;
mod request;
mod settings;
mod sign_in;
mod tray;
mod vault;
mod window;

use tauri::{Manager, ipc::Invoke};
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

/// The sign-in window shows websites, which must never reach Omnify's commands. Tauri
/// already refuses other origins; this also refuses the window itself.
fn only_from_main(
    handler: impl Fn(Invoke) -> bool + Send + Sync + 'static,
) -> impl Fn(Invoke) -> bool + Send + Sync + 'static {
    move |invoke| {
        if invoke.message.webview_ref().label() == window::MAIN {
            return handler(invoke);
        }
        invoke.resolver.reject("not allowed");
        true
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
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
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
        .invoke_handler(only_from_main(tauri::generate_handler![
            backup::backup_database,
            backup::restore_database,
            backup::auto::auto_backup_status,
            backup::auto::choose_backup_folder,
            backup::auto::open_backup_folder,
            backup::auto::set_auto_backup,
            daily::daily_delete,
            daily::daily_dismiss,
            daily::daily_list,
            daily::daily_restore,
            daily::daily_run_now,
            daily::daily_save,
            daily::daily_set_done,
            daily::daily_set_enabled,
            daily::daily_test,
            engine::engine_install,
            engine::engine_installed,
            engine::engine_search,
            engine::engine_stop,
            family::family_list,
            family::family_save,
            family::family_trash,
            settings::get_settings,
            settings::preview_chime,
            settings::set_autostart,
            settings::set_chimes,
            settings::set_notifications,
            settings::set_shortcut,
            settings::set_start_maximized,
            settings::set_theme,
            sign_in::clear_sign_ins,
            sign_in::sign_in,
            vault::vault_copy,
            vault::vault_delete,
            vault::vault_get,
            vault::vault_list,
            vault::vault_save,
            vault::transfer::vault_choose_import,
            vault::transfer::vault_export,
            vault::transfer::vault_import,
            window::set_show_on_next_start,
        ]))
        .on_window_event(window::hide_on_close)
        .manage(engine::Engine::default())
        .setup(|app| {
            let app = app.handle();
            let database = app.path().app_config_dir()?.join(db::DB_FILE);
            let pool = tauri::async_runtime::block_on(db::open(&database))?;
            settings::init(app, pool)?;
            tray::create(app)?;
            pomodoro::start(app.clone());
            daily::start(app.clone());
            backup::auto::start(app.clone());
            family::start(app.clone());
            window::show_on_start(app);
            Ok(())
        })
        .run(context)
        .expect("error while running tauri application");
}
