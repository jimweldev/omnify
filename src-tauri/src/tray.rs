use tauri::{
    AppHandle,
    image::Image,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

use crate::{pomodoro::Phase, window};

const TRAY_ID: &str = "main";
const ICON_SIZE: u32 = 32;
const APP_NAME: &str = if cfg!(debug_assertions) {
    "Omnify (Dev)"
} else {
    "Omnify"
};

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Omnify", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(APP_NAME)
        .menu(&Menu::with_items(app, &[&open, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => window::show(app),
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
                window::show(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

pub fn show_phase(app: &AppHandle, phase: Phase, minutes_left: u32) -> tauri::Result<()> {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return Ok(());
    };
    let (label, color) = match phase {
        Phase::Work => ("Work", [220, 38, 38]),
        Phase::Break => ("Break", [22, 163, 74]),
    };
    tray.set_icon(Some(Image::new_owned(disc(color), ICON_SIZE, ICON_SIZE)))?;
    tray.set_tooltip(Some(format!(
        "{APP_NAME}: {label}, {minutes_left} min left"
    )))
}

/// RGBA pixels of a filled circle with a smooth edge.
fn disc([r, g, b]: [u8; 3]) -> Vec<u8> {
    let center = (ICON_SIZE as f32 - 1.0) / 2.0;
    let radius = ICON_SIZE as f32 / 2.0 - 1.0;
    (0..ICON_SIZE * ICON_SIZE)
        .flat_map(|i| {
            let x = (i % ICON_SIZE) as f32 - center;
            let y = (i / ICON_SIZE) as f32 - center;
            let coverage = (radius + 0.5 - x.hypot(y)).clamp(0.0, 1.0);
            [r, g, b, (coverage * 255.0) as u8]
        })
        .collect()
}
