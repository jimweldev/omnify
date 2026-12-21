use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

mod alarms;
mod db;
mod placement;
mod pomodoro;
mod settings;
mod vault;

/// Argument passed to the app when it is launched by autostart at login.
/// Passed by autostart. The app always starts in the tray now; the argument
/// is kept so existing startup entries keep matching.
const AUTOSTART_ARG: &str = "--autostart";

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

/// Show, un-minimize and focus the main window (also puts it back on the taskbar).
/// When it was hidden or minimized, it is first placed per the "Window
/// position" setting.
pub(crate) fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let opening = !window.is_visible().unwrap_or(false) || window.is_minimized().unwrap_or(false);
        if opening {
            if let Some(state) = app.try_state::<placement::WindowPlacement>() {
                let _ = window.unminimize();
                placement::apply(app, &window, state.get());
            }
        }
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Turn autostart on the first time the installed (release) app runs. After
/// that the user's choice from the tray menu is respected.
///
/// Debug builds (`tauri dev`) leave startup alone. The Windows startup entry
/// is named after the product ("omnify"), so it is shared with the installed
/// app, and dev would otherwise point it at `target\debug\omnify.exe`.
fn init_autostart(app: &AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    let Ok(config_dir) = app.path().app_config_dir() else {
        return;
    };
    let marker = config_dir.join(".autostart-initialized");

    if marker.exists() {
        return;
    }
    if app.autolaunch().enable().is_ok() {
        let _ = std::fs::create_dir_all(&config_dir);
        let _ = std::fs::write(&marker, "");
    }
}

/// On the very first run, say where the app went: nothing else appears.
fn hint_first_tray_start(app: &AppHandle) {
    use tauri_plugin_notification::NotificationExt;
    let Ok(config_dir) = app.path().app_config_dir() else {
        return;
    };
    let marker = config_dir.join(".tray-hint-shown");
    if marker.exists() {
        return;
    }
    let _ = app
        .notification()
        .builder()
        .title("omnify is running in the tray")
        .body("Click the tray icon or press Ctrl+Shift+Space to open it.")
        .show();
    let _ = std::fs::create_dir_all(&config_dir);
    let _ = std::fs::write(&marker, "");
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Show omnify", true, None::<&str>)?;
    let autostart = CheckMenuItem::with_id(
        app,
        "autostart",
        "Start on login",
        // Dev builds must not change the installed app's startup entry.
        !cfg!(debug_assertions),
        app.autolaunch().is_enabled().unwrap_or(false),
        None::<&str>,
    )?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &autostart, &separator, &quit])?;

    let autostart_item = autostart.clone();
    *app.state::<settings::TrayAutostart>().0.lock().unwrap() = Some(autostart.clone());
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
        .plugin(settings::shortcut_plugin())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(alarms::Alarms::default())
        .manage(settings::TrayAutostart::default())
        .setup(|app| {
            let handle = app.handle();
            app.manage(placement::WindowPlacement::load(handle));
            init_autostart(handle);
            build_tray(handle)?;
            pomodoro::start(handle.clone());
            alarms::start(handle.clone());

            // The window starts hidden (see tauri.conf.json) and stays that
            // way: omnify lives in the tray. Open it from the tray icon, the
            // shortcut, or by launching it again.
            //
            // Dev builds still open the window, since they restart on every
            // Rust change and a hidden window there would just get in the way.
            if cfg!(debug_assertions) {
                show_main_window(handle);
            } else {
                hint_first_tray_start(handle);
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
            alarms::snooze_alarm,
            settings::set_show_shortcut,
            settings::get_autostart,
            settings::set_autostart,
            placement::get_window_placement,
            placement::set_window_placement,
            vault::vault_encrypt,
            vault::vault_reveal,
            vault::vault_copy
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
