//! Commands behind the Settings screen: the show-app shortcut and start on login.

use std::sync::Mutex;

use tauri::{menu::CheckMenuItem, AppHandle, Manager, State, Wry};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// The tray's "Start on login" item, kept so Settings can update its check mark.
#[derive(Default)]
pub struct TrayAutostart(pub Mutex<Option<CheckMenuItem<Wry>>>);

/// The global shortcut plugin. Its one shortcut toggles the main window:
/// hidden or in the background, it comes to the front; in front, it hides.
pub fn shortcut_plugin() -> tauri::plugin::TauriPlugin<Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _shortcut, event| {
            if event.state() != ShortcutState::Pressed {
                return;
            }
            let Some(window) = app.get_webview_window("main") else {
                return;
            };
            let in_front = window.is_visible().unwrap_or(false)
                && !window.is_minimized().unwrap_or(false)
                && window.is_focused().unwrap_or(false);
            if in_front {
                let _ = window.hide();
            } else {
                crate::show_main_window(app);
            }
        })
        .build()
}

/// Replaces the show-app shortcut, e.g. "Ctrl+Shift+Space"; `None` turns it off.
/// Fails if the text isn't a valid shortcut or another app already owns it.
#[tauri::command]
pub fn set_show_shortcut(app: AppHandle, shortcut: Option<String>) -> Result<(), String> {
    let manager = app.global_shortcut();
    manager.unregister_all().map_err(|e| e.to_string())?;
    if let Some(text) = shortcut.filter(|s| !s.trim().is_empty()) {
        let parsed: Shortcut = text.parse().map_err(|e| format!("{e}"))?;
        manager
            .register(parsed)
            .map_err(|_| format!("{text} is already used by another app"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn get_autostart(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

/// Turns start on login on or off, and returns the resulting state.
#[tauri::command]
pub fn set_autostart(
    app: AppHandle,
    tray: State<'_, TrayAutostart>,
    enabled: bool,
) -> Result<bool, String> {
    if cfg!(debug_assertions) {
        return Err("Dev builds can't change start on login (it belongs to the installed app)".into());
    }
    let launcher = app.autolaunch();
    if enabled {
        launcher.enable()
    } else {
        launcher.disable()
    }
    .map_err(|e| e.to_string())?;
    let now = launcher.is_enabled().unwrap_or(false);
    if let Some(item) = tray.0.lock().unwrap().as_ref() {
        let _ = item.set_checked(now);
    }
    Ok(now)
}
