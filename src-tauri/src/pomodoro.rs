use std::{thread, time::Duration};

use chrono::{Local, Timelike};
use tauri::AppHandle;

use crate::tray;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Phase {
    Work,
    Break,
}

/// The schedule is fixed to the clock: work from :00 and :30 for 25 minutes, then a
/// 5 minute break. Returns the phase and the minutes left in it, rounded up.
/// Keep in sync with src/lib/pomodoro.ts.
fn phase_at(minute: u32) -> (Phase, u32) {
    match minute % 30 {
        m @ 0..25 => (Phase::Work, 25 - m),
        m => (Phase::Break, 30 - m),
    }
}

/// Keeps the tray icon on the current phase, also while the window is hidden.
/// Reading the clock every second keeps it right after sleep or a clock change.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let mut shown = None;
        loop {
            let current = phase_at(Local::now().minute());
            if shown != Some(current) && tray::show_phase(&app, current.0, current.1).is_ok() {
                shown = Some(current);
            }
            thread::sleep(Duration::from_secs(1));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_the_fixed_schedule() {
        for minute in 0..60 {
            let expected = match minute {
                0..=24 | 30..=54 => Phase::Work,
                _ => Phase::Break,
            };
            assert_eq!(phase_at(minute).0, expected, "minute {minute}");
        }
        assert_eq!(phase_at(0), (Phase::Work, 25));
        assert_eq!(phase_at(24), (Phase::Work, 1));
        assert_eq!(phase_at(25), (Phase::Break, 5));
        assert_eq!(phase_at(30), (Phase::Work, 25));
        assert_eq!(phase_at(59), (Phase::Break, 1));
    }
}
