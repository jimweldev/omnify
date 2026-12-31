use std::{thread, time::Duration};

use chrono::{Local, Timelike};
use serde::Deserialize;
use tauri::AppHandle;

use crate::{chime, settings, tray};

#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase")]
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

/// True for the first seconds of a phase.
fn just_started(minute: u32, second: u32) -> bool {
    matches!(minute % 30, 0 | 25) && second < 5
}

/// Keeps the tray icon on the current phase and plays the chimes, also while the
/// window is hidden.
/// Reading the clock every second keeps it right after sleep or a clock change.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let mut shown = None;
        let mut last_phase = None;
        loop {
            let now = Local::now();
            let current = phase_at(now.minute());
            if shown != Some(current) && tray::show_phase(&app, current.0, current.1).is_ok() {
                shown = Some(current);
            }
            // No chime at launch, or for a phase that began while the computer slept.
            let chimes = settings::chimes(&app);
            if last_phase
                .replace(current.0)
                .is_some_and(|last| last != current.0)
                && just_started(now.minute(), now.second())
                && chimes.enabled(current.0)
            {
                thread::spawn(move || {
                    if let Err(error) = chime::play(current.0, chimes) {
                        eprintln!("could not play the chime: {error}");
                    }
                });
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

    #[test]
    fn chimes_only_at_the_start_of_a_phase() {
        for minute in [0, 25, 30, 55] {
            assert!(just_started(minute, 0) && just_started(minute, 4));
            assert!(!just_started(minute, 5));
        }
        assert!(!just_started(24, 59) && !just_started(26, 0));
    }
}
