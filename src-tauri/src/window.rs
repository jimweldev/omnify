use std::{
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
};

use tauri::{AppHandle, Manager, Runtime, Window, WindowEvent};

/// The label of Omnify's own window.
pub const MAIN: &str = "main";

/// Passed by the startup entry so Omnify starts in the tray without a window.
pub const AUTOSTART_ARG: &str = "--autostart";

const SHOW_ON_START_FILE: &str = "show-on-start";

/// Whether to maximize the window the first time it is shown. Not done earlier, because
/// maximizing a hidden window can make it visible, also when Omnify starts in the tray.
pub struct MaximizeOnFirstShow(pub AtomicBool);

pub fn show<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window(MAIN) {
        if app
            .try_state::<MaximizeOnFirstShow>()
            .is_some_and(|maximize| maximize.0.swap(false, Ordering::Relaxed))
        {
            let _ = window.maximize();
        }
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Closing the main window only hides it; Omnify keeps running in the tray.
pub fn hide_on_close(window: &Window, event: &WindowEvent) {
    if window.label() == MAIN
        && let WindowEvent::CloseRequested { api, .. } = event
    {
        api.prevent_close();
        let _ = window.hide();
    }
}

/// Shows the window unless Omnify was started automatically at sign-in.
pub fn show_on_start(app: &AppHandle) {
    let requested = show_on_start_file(app).is_ok_and(|file| std::fs::remove_file(file).is_ok());
    if requested || !std::env::args().any(|arg| arg == AUTOSTART_ARG) {
        show(app);
    }
}

/// Restarts and updates reuse the current launch arguments, so an auto-started
/// Omnify would come back hidden. This makes the next start open the window.
#[tauri::command]
pub fn set_show_on_next_start(app: AppHandle, show: bool) -> Result<(), String> {
    let file = show_on_start_file(&app)?;
    if show {
        std::fs::write(file, "").map_err(|error| error.to_string())
    } else {
        let _ = std::fs::remove_file(file);
        Ok(())
    }
}

fn show_on_start_file(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join(SHOW_ON_START_FILE))
        .map_err(|error| error.to_string())
}
