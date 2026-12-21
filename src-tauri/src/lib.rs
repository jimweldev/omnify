use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

mod alarms;
mod db;
mod pomodoro;

/// Argument passed to the app when it is launched by autostart at login.
/// When present, the app starts hidden in the tray.
const AUTOSTART_ARG: &str = "--autostart";

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

/// Show, un-minimize and focus the main window (also puts it back on the taskbar).
fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Turn autostart on the first time the installed (release) app runs. After
/// that the user's choice from the tray menu is respected.
///
/// Debug builds (`tauri dev`) never register for startup: they would point
/// Windows at `target\debug\omnify.exe`. Instead they remove any such entry
/// and the first-run marker, so the installed app still enables itself.
fn init_autostart(app: &AppHandle) {
    let Ok(config_dir) = app.path().app_config_dir() else {
        return;
    };
    let marker = config_dir.join(".autostart-initialized");

    if cfg!(debug_assertions) {
        if app.autolaunch().is_enabled().unwrap_or(false) {
            let _ = app.autolaunch().disable();
        }
        let _ = std::fs::remove_file(&marker);
        return;
    }

    if marker.exists() {
        return;
    }
    if app.autolaunch().enable().is_ok() {
        let _ = std::fs::create_dir_all(&config_dir);
        let _ = std::fs::write(&marker, "");
    }
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Show omnify", true, None::<&str>)?;
    let autostart = CheckMenuItem::with_id(
        app,
        "autostart",
        "Start on login",
        true,
        app.autolaunch().is_enabled().unwrap_or(false),
        None::<&str>,
    )?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &autostart, &separator, &quit])?;

    let autostart_item = autostart.clone();
    TrayIconBuilder::with_id("main")
        .icon(app.default_window_icon().cloned().expect("app has no icon"))
        .tooltip("omnify")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "autostart" => {
                let launcher = app.autolaunch();
                let enabled = launcher.is_enabled().unwrap_or(false);
                let _ = if enabled {
                    launcher.disable()
                } else {
                    launcher.enable()
                };
                let _ = autostart_item.set_checked(launcher.is_enabled().unwrap_or(false));
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be registered first: a second launch focuses the running instance instead.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![AUTOSTART_ARG]),
        ))
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(db::DB_URL, db::migrations())
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(alarms::Alarms::default())
        .setup(|app| {
            let handle = app.handle();
            init_autostart(handle);
            build_tray(handle)?;
            pomodoro::start(handle.clone());
            alarms::start(handle.clone());

            // The window starts hidden (see tauri.conf.json). Show it unless
            // we were launched by autostart, in which case stay in the tray.
            let launched_by_autostart = std::env::args().any(|arg| arg == AUTOSTART_ARG);
            if !launched_by_autostart {
                show_main_window(handle);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window hides it (removing it from the taskbar) instead
            // of quitting. Use "Quit" in the tray menu to exit.
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            alarms::set_alarms,
            alarms::snooze_alarm
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
