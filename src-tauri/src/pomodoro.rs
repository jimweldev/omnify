//! Fixed, clock-aligned Pomodoro schedule:
//!   x:00–x:25 focus, x:25–x:30 break, x:30–x:55 focus, x:55–x:00 break.
//!
//! Tracked here in Rust (not in the webview) so phase changes are detected on
//! time even when the window is hidden in the tray and the page is throttled.

use std::{thread, time::Duration};

use chrono::{Local, Timelike};
use serde::Serialize;
use tauri::{image::Image, AppHandle, Emitter};

pub const PHASE_CHANGED_EVENT: &str = "pomodoro://phase-changed";

#[derive(Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Focus,
    Break,
}

impl Phase {
    fn label(self) -> &'static str {
        match self {
            Phase::Focus => "Focus",
            Phase::Break => "Break",
        }
    }

    /// Tray colour: tomato red for focus, green (theme success) for break.
    fn color(self) -> [u8; 3] {
        match self {
            Phase::Focus => [255, 99, 71], // tomato
            Phase::Break => [20, 129, 97], // green
        }
    }
}

/// A filled, anti-aliased circle in the phase colour, for the tray.
fn tray_icon(phase: Phase) -> Image<'static> {
    const SIZE: u32 = 64;
    const SAMPLES: u32 = 4; // per axis, for smooth edges
    let [r, g, b] = phase.color();
    let center = SIZE as f32 / 2.0;
    let radius = center - 2.0;

    let mut rgba = Vec::with_capacity((SIZE * SIZE * 4) as usize);
    for y in 0..SIZE {
        for x in 0..SIZE {
            let mut inside = 0;
            for sy in 0..SAMPLES {
                for sx in 0..SAMPLES {
                    let px = x as f32 + (sx as f32 + 0.5) / SAMPLES as f32 - center;
                    let py = y as f32 + (sy as f32 + 0.5) / SAMPLES as f32 - center;
                    if px * px + py * py <= radius * radius {
                        inside += 1;
                    }
                }
            }
            let alpha = (inside * 255 / (SAMPLES * SAMPLES)) as u8;
            rgba.extend_from_slice(&[r, g, b, alpha]);
        }
    }
    Image::new_owned(rgba, SIZE, SIZE)
}

/// Phase for a minute of the hour, and the minute that phase ends at.
fn phase_at(minute: u32) -> (Phase, u32) {
    match minute {
        0..=24 => (Phase::Focus, 25),
        25..=29 => (Phase::Break, 30),
        30..=54 => (Phase::Focus, 55),
        _ => (Phase::Break, 60),
    }
}

#[derive(Clone, Serialize)]
struct PhaseChanged {
    phase: Phase,
}

/// Start the background ticker: emits [`PHASE_CHANGED_EVENT`] at each boundary
/// and keeps the tray icon colour and tooltip in step with the current phase.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let mut last_phase: Option<Phase> = None;
        let mut last_tooltip = String::new();

        loop {
            let now = Local::now();
            let (phase, end_minute) = phase_at(now.minute());

            if last_phase != Some(phase) {
                if let Some(tray) = app.tray_by_id("main") {
                    let _ = tray.set_icon(Some(tray_icon(phase)));
                }
                // No chime on startup, only on a real change.
                if last_phase.is_some() {
                    let _ = app.emit(PHASE_CHANGED_EVENT, PhaseChanged { phase });
                }
            }
            last_phase = Some(phase);

            let seconds_left = end_minute * 60 - (now.minute() * 60 + now.second());
            let minutes_left = seconds_left.div_ceil(60);
            let tooltip = format!("omnify · {} · {minutes_left} min left", phase.label());
            if tooltip != last_tooltip {
                if let Some(tray) = app.tray_by_id("main") {
                    let _ = tray.set_tooltip(Some(&tooltip));
                }
                last_tooltip = tooltip;
            }

            thread::sleep(Duration::from_millis(250));
        }
    });
}
