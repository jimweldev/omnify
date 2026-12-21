//! Where the main window goes each time it opens: the "Window position" setting.
//!
//! Applied on every show (startup, tray, shortcut, second launch), on the
//! monitor under the mouse pointer. Saved to a small file in the app's config
//! folder so it is known at startup, before the frontend has loaded.

use std::sync::Mutex;

use tauri::{AppHandle, Manager, Monitor, PhysicalPosition, PhysicalSize, State, WebviewWindow};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Placement {
    /// Wherever it was when it was hidden.
    Last,
    Center,
    Maximized,
    LeftHalf,
    RightHalf,
}

impl Placement {
    fn id(self) -> &'static str {
        match self {
            Placement::Last => "last",
            Placement::Center => "center",
            Placement::Maximized => "maximized",
            Placement::LeftHalf => "left",
            Placement::RightHalf => "right",
        }
    }

    fn parse(id: &str) -> Option<Self> {
        Some(match id.trim() {
            "last" => Placement::Last,
            "center" => Placement::Center,
            // "fullscreen" was an option once; maximized is the closest.
            "maximized" | "fullscreen" => Placement::Maximized,
            "left" => Placement::LeftHalf,
            "right" => Placement::RightHalf,
            _ => return None,
        })
    }
}

const DEFAULT: Placement = Placement::Center;
const FILE_NAME: &str = "window-placement";

pub struct WindowPlacement(Mutex<Placement>);

impl WindowPlacement {
    pub fn load(app: &AppHandle) -> Self {
        let saved = app
            .path()
            .app_config_dir()
            .ok()
            .and_then(|dir| std::fs::read_to_string(dir.join(FILE_NAME)).ok())
            .and_then(|text| Placement::parse(&text));
        WindowPlacement(Mutex::new(saved.unwrap_or(DEFAULT)))
    }

    pub fn get(&self) -> Placement {
        *self.0.lock().unwrap()
    }
}

/// The monitor under the mouse pointer, else the window's, else the primary.
fn target_monitor(app: &AppHandle, window: &WebviewWindow) -> Option<Monitor> {
    app.cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| window.current_monitor().ok().flatten())
        .or_else(|| window.primary_monitor().ok().flatten())
}

/// Moves and sizes the window for `placement`. Call before showing it.
pub fn apply(app: &AppHandle, window: &WebviewWindow, placement: Placement) {
    if placement == Placement::Last {
        return;
    }
    if placement != Placement::Maximized && window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
    }

    let Some(monitor) = target_monitor(app, window) else {
        return;
    };
    let area = monitor.work_area();
    let (ax, ay) = (area.position.x, area.position.y);
    let (aw, ah) = (area.size.width as i32, area.size.height as i32);

    match placement {
        Placement::Last => {}
        Placement::Center => {
            let size = window.outer_size().unwrap_or(PhysicalSize::new(1100, 720));
            let w = (size.width as i32).min(aw);
            let h = (size.height as i32).min(ah);
            if w != size.width as i32 || h != size.height as i32 {
                let _ = window.set_size(PhysicalSize::new(w as u32, h as u32));
            }
            let _ = window.set_position(PhysicalPosition::new(ax + (aw - w) / 2, ay + (ah - h) / 2));
        }
        Placement::Maximized => {
            // Move onto the target monitor first, so it maximizes there.
            let _ = window.set_position(PhysicalPosition::new(ax + 40, ay + 40));
            let _ = window.maximize();
        }
        Placement::LeftHalf | Placement::RightHalf => {
            let half = aw / 2;
            let x = if placement == Placement::LeftHalf { ax } else { ax + aw - half };
            let _ = window.set_position(PhysicalPosition::new(x, ay));
            let _ = window.set_size(PhysicalSize::new(half as u32, ah as u32));
        }
    }
}

#[tauri::command]
pub fn get_window_placement(state: State<'_, WindowPlacement>) -> String {
    state.get().id().to_string()
}

/// Saves the setting and applies it right away, so the user sees what it does.
#[tauri::command]
pub fn set_window_placement(
    app: AppHandle,
    state: State<'_, WindowPlacement>,
    placement: String,
) -> Result<(), String> {
    let placement = Placement::parse(&placement).ok_or("Unknown window position")?;
    *state.0.lock().unwrap() = placement;
    if let Ok(dir) = app.path().app_config_dir() {
        let _ = std::fs::create_dir_all(&dir);
        std::fs::write(dir.join(FILE_NAME), placement.id()).map_err(|e| e.to_string())?;
    }
    if let Some(window) = app.get_webview_window("main") {
        apply(&app, &window, placement);
    }
    Ok(())
}
