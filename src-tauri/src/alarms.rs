//! Phone-style alarms for daily tasks.
//!
//! The webview owns the task list (in SQLite) and hands the alarms over with
//! `set_alarms` after every change. This thread checks the clock and rings
//! them on time, even while the window is hidden in the tray (where webview
//! timers get throttled).

use std::{
    sync::Mutex,
    thread,
    time::Duration,
};

use chrono::{DateTime, Datelike, Local, Timelike};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

pub const ALARM_EVENT: &str = "tasks://alarm";

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Alarm {
    id: i64,
    title: String,
    /// Minutes after midnight.
    minute: u32,
    /// Bit 0 = Sunday ... bit 6 = Saturday; 0 = once.
    days: u8,
    enabled: bool,
    /// Local date (YYYY-MM-DD) the task was marked done: skip today's ring.
    done_on: Option<String>,
}

struct Snooze {
    id: i64,
    title: String,
    minute: u32,
    at: DateTime<Local>,
}

#[derive(Default)]
pub struct Alarms {
    alarms: Mutex<Vec<Alarm>>,
    snoozes: Mutex<Vec<Snooze>>,
}

#[derive(Clone, Serialize)]
struct AlarmFired {
    id: i64,
    title: String,
    minute: u32,
    snoozed: bool,
}

#[tauri::command]
pub fn set_alarms(alarms: Vec<Alarm>, state: State<'_, Alarms>) {
    let ids: Vec<i64> = alarms.iter().map(|a| a.id).collect();
    // A snooze for a deleted task is dropped. (One-off alarms switch
    // themselves off when they ring, so a snooze must survive that.)
    state
        .snoozes
        .lock()
        .unwrap()
        .retain(|snooze| ids.contains(&snooze.id));
    *state.alarms.lock().unwrap() = alarms;
}

#[tauri::command]
pub fn snooze_alarm(id: i64, title: String, minute: u32, minutes: u32, state: State<'_, Alarms>) {
    let at = Local::now() + chrono::Duration::minutes(minutes.max(1) as i64);
    let mut snoozes = state.snoozes.lock().unwrap();
    snoozes.retain(|snooze| snooze.id != id);
    snoozes.push(Snooze { id, title, minute, at });
}

fn rings_now(alarm: &Alarm, now: &DateTime<Local>, today: &str) -> bool {
    let weekday_bit = 1u8 << now.weekday().num_days_from_sunday();
    alarm.enabled
        && alarm.minute == now.hour() * 60 + now.minute()
        && (alarm.days == 0 || alarm.days & weekday_bit != 0)
        && alarm.done_on.as_deref() != Some(today)
}

fn ring(app: &AppHandle, fired: AlarmFired) {
    let _ = app
        .notification()
        .builder()
        .title(if fired.snoozed { "Snoozed task" } else { "Task reminder" })
        .body(&fired.title)
        .show();

    // Like a phone alarm: bring the app up so it can be dismissed or snoozed.
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    let _ = app.emit(ALARM_EVENT, fired);
}

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        // Don't ring for the minute the app started in.
        let mut last_minute = Local::now().format("%Y-%m-%d %H:%M").to_string();

        loop {
            let now = Local::now();
            let state = app.state::<Alarms>();

            // Snoozes ring at their exact second.
            let due: Vec<Snooze> = {
                let mut snoozes = state.snoozes.lock().unwrap();
                let (due, waiting) = snoozes.drain(..).partition(|s| s.at <= now);
                *snoozes = waiting;
                due
            };
            for snooze in due {
                ring(
                    &app,
                    AlarmFired {
                        id: snooze.id,
                        title: snooze.title,
                        minute: snooze.minute,
                        snoozed: true,
                    },
                );
            }

            let minute_key = now.format("%Y-%m-%d %H:%M").to_string();
            if minute_key != last_minute {
                last_minute = minute_key;
                let today = now.format("%Y-%m-%d").to_string();
                let ringing: Vec<Alarm> = state
                    .alarms
                    .lock()
                    .unwrap()
                    .iter()
                    .filter(|alarm| rings_now(alarm, &now, &today))
                    .cloned()
                    .collect();
                for alarm in ringing {
                    ring(
                        &app,
                        AlarmFired {
                            id: alarm.id,
                            title: alarm.title,
                            minute: alarm.minute,
                            snoozed: false,
                        },
                    );
                }
            }

            thread::sleep(Duration::from_millis(500));
        }
    });
}
