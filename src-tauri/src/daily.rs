//! Reminders that go off at a set time like an alarm, and can also send API requests.

use std::{collections::BTreeMap, thread, time::Duration};

use chrono::{DateTime, Datelike, Days, Local, NaiveDate, NaiveTime, TimeZone, Timelike};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

use crate::{
    chime,
    request::{self, Logins, Reply, Request},
    settings::{self, SettingsState},
    vault,
};

/// Tells the page to load the tasks again.
const CHANGED_EVENT: &str = "daily-changed";
const TIME_FORMAT: &str = "%H:%M";
/// Requests that are later than this, for example because the computer slept, are
/// skipped unless the task allows it. Running them hours late could do harm.
const REQUEST_GRACE_SECONDS: i64 = 5 * 60;
/// Late requests are often sent right after the computer starts or wakes up, when it may
/// not be online yet.
const CONNECT_RETRIES: u32 = 12;
const CONNECT_RETRY_DELAY: Duration = Duration::from_secs(10);
const ALL_DAYS: u8 = 0b111_1111;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Action {
    requests: Vec<Request>,
    /// Whether the alarm sends the requests. If not, the user sends them from the page.
    #[serde(default = "auto_send_default")]
    auto_send: bool,
    /// Whether requests that missed their time are still sent later the same day.
    #[serde(default)]
    send_late: bool,
    /// The id of each vault credential by the name the requests use, so a credential can
    /// be renamed without breaking the task.
    vault: BTreeMap<String, String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum RunStatus {
    Ok,
    Failed,
    Missed,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct LastRun {
    /// Unix seconds.
    at: i64,
    status: RunStatus,
    message: String,
    /// Whether the user has dealt with this failure, so it is no longer an action item.
    #[serde(default)]
    dismissed: bool,
}

/// For tasks saved before the setting existed.
fn auto_send_default() -> bool {
    true
}

/// What the form sends.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Draft {
    name: String,
    time: String,
    days: u8,
    requests: Vec<Request>,
    auto_send: bool,
    send_late: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyTask {
    id: String,
    name: String,
    time: String,
    days: u8,
    enabled: bool,
    /// Sends `requests` to the page next to the other fields.
    #[serde(flatten)]
    action: Action,
    #[serde(skip)]
    checked_until: i64,
    #[serde(skip)]
    done_on: Option<String>,
    done_today: bool,
    last_run: Option<LastRun>,
}

#[derive(FromRow)]
struct Row {
    id: String,
    name: String,
    time: String,
    days: u8,
    enabled: bool,
    action: String,
    checked_until: i64,
    done_on: Option<String>,
    last_run: Option<String>,
}

#[derive(Debug, PartialEq)]
enum Due {
    No,
    Run,
    /// Late: still remind, but don't send the requests.
    RemindOnly,
    Missed,
}

impl DailyTask {
    fn from_row(row: Row, today: NaiveDate) -> Result<Self, String> {
        Ok(Self {
            action: serde_json::from_str(&row.action).map_err(|error| error.to_string())?,
            last_run: row
                .last_run
                .and_then(|json| serde_json::from_str(&json).ok()),
            done_today: row.done_on.as_deref() == Some(today.to_string().as_str()),
            id: row.id,
            name: row.name,
            time: row.time,
            days: row.days,
            enabled: row.enabled,
            checked_until: row.checked_until,
            done_on: row.done_on,
        })
    }

    fn sends_automatically(&self) -> bool {
        self.action.auto_send && !self.action.requests.is_empty()
    }

    /// The most recent time this should have gone off, up to a week back.
    fn latest_alarm<Tz: TimeZone>(&self, now: &DateTime<Tz>) -> Option<DateTime<Tz>> {
        let time = NaiveTime::parse_from_str(&self.time, TIME_FORMAT).ok()?;
        (0..=7).find_map(|back| {
            let date = now.date_naive().checked_sub_days(Days::new(back))?;
            if self.days & (1 << date.weekday().num_days_from_monday()) == 0 {
                return None;
            }
            // A time skipped by daylight saving has no alarm that day.
            let alarm = now
                .timezone()
                .from_local_datetime(&date.and_time(time))
                .earliest()?;
            (alarm <= *now).then_some(alarm)
        })
    }

    fn due<Tz: TimeZone>(&self, now: &DateTime<Tz>) -> Due {
        let Some(alarm) = self.latest_alarm(now).filter(|_| self.enabled) else {
            return Due::No;
        };
        let date = alarm.date_naive();
        if alarm.timestamp() <= self.checked_until
            || self.done_on.as_deref() == Some(date.to_string().as_str())
        {
            return Due::No;
        }
        // A reminder is still useful later the same day.
        if now.timestamp() - alarm.timestamp() < REQUEST_GRACE_SECONDS {
            Due::Run
        } else if date != now.date_naive() {
            Due::Missed
        } else if !self.sends_automatically() || self.action.send_late {
            Due::Run
        } else {
            Due::RemindOnly
        }
    }
}

#[tauri::command]
pub async fn daily_list(state: State<'_, SettingsState>) -> Result<Vec<DailyTask>, String> {
    list(&state.pool).await
}

/// Adds a task, or replaces the one with the given id.
#[tauri::command]
pub async fn daily_save(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: Option<String>,
    draft: Draft,
) -> Result<(), String> {
    let known = match &id {
        Some(id) => find(&state.pool, id).await?.action.vault,
        None => BTreeMap::new(),
    };
    let vault = resolve(&app, &draft.requests, known).await?;
    save(&state.pool, id, draft, vault, Local::now().timestamp()).await?;
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(())
}

#[tauri::command]
pub async fn daily_set_enabled(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
    enabled: bool,
) -> Result<(), String> {
    // Switching it on must not set off an alarm that passed while it was off.
    sqlx::query("UPDATE daily_tasks SET enabled = ?, checked_until = ? WHERE id = ?")
        .bind(enabled)
        .bind(Local::now().timestamp())
        .bind(id)
        .execute(&state.pool)
        .await
        .map_err(|error| error.to_string())?;
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(())
}

#[tauri::command]
pub async fn daily_set_done(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
    done: bool,
) -> Result<(), String> {
    let now = Local::now();
    // Unmarking it must not set off an alarm that has already passed.
    sqlx::query("UPDATE daily_tasks SET done_on = ?, checked_until = ? WHERE id = ?")
        .bind(done.then(|| now.date_naive().to_string()))
        .bind(now.timestamp())
        .bind(&id)
        .execute(&state.pool)
        .await
        .map_err(|error| error.to_string())?;
    if done {
        dismiss(&state.pool, &id).await?;
    }
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(())
}

/// Takes the task's last failure off the action items. The next one is listed again.
#[tauri::command]
pub async fn daily_dismiss(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
) -> Result<(), String> {
    dismiss(&state.pool, &id).await?;
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(())
}

/// Moves it to the trash, where it no longer runs.
#[tauri::command]
pub async fn daily_delete(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
) -> Result<(), String> {
    trash(&state.pool, &id).await?;
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(())
}

#[tauri::command]
pub async fn daily_restore(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
) -> Result<(), String> {
    restore(&state.pool, &id, Local::now().timestamp()).await?;
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(())
}

/// Sends the requests now and returns how each one went, which the page shows. Without
/// requests, shows the reminder the way the alarm does.
#[tauri::command]
pub async fn daily_run_now(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
) -> Result<Vec<Reply>, String> {
    let task = find(&state.pool, &id).await?;
    if task.action.requests.is_empty() {
        remind(&app, &task);
    }
    let replies = send(&app, &task).await;
    finish(&app, &task, Local::now().date_naive(), &replies).await;
    Ok(replies)
}

/// Sends requests that aren't saved yet, to see what they return.
#[tauri::command]
pub async fn daily_test(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: Option<String>,
    requests: Vec<Request>,
) -> Result<Vec<Reply>, String> {
    request::validate(&requests)?;
    let known = match &id {
        Some(id) => find(&state.pool, id).await?.action.vault,
        None => BTreeMap::new(),
    };
    let vault = resolve(&app, &requests, known).await?;
    let logins = load_logins(&app, &vault).await?;
    Ok(request::send_all(&requests, &logins).await)
}

/// Checks for due tasks every minute, also while the window is hidden. Reading the
/// clock every second keeps it right after sleep or a clock change.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let mut checked = None;
        loop {
            let now = Local::now();
            let minute = (now.date_naive(), now.hour(), now.minute());
            if checked != Some(minute) {
                match tauri::async_runtime::block_on(check(&app, now)) {
                    Ok(()) => {
                        // Yesterday's check marks no longer count.
                        if checked.is_some_and(|(date, ..)| date != minute.0) {
                            let _ = app.emit(CHANGED_EVENT, ());
                        }
                        checked = Some(minute);
                    }
                    Err(error) => eprintln!("could not check the daily tasks: {error}"),
                }
            }
            thread::sleep(Duration::from_secs(1));
        }
    });
}

async fn check(app: &AppHandle, now: DateTime<Local>) -> Result<(), String> {
    let pool = &app.state::<SettingsState>().pool;
    for task in list(pool).await? {
        let due = task.due(&now);
        if due == Due::No || !claim(pool, &task, now.timestamp()).await? {
            continue;
        }
        let alarm = task.latest_alarm(&now).unwrap_or(now);
        let missed = |message: &str| LastRun {
            at: alarm.timestamp(),
            status: RunStatus::Missed,
            message: message.into(),
            dismissed: false,
        };
        if due == Due::Missed {
            let missed = missed("Omnify wasn't running, or the PC was asleep");
            record(app, &task.id, &missed).await;
            continue;
        }
        remind(app, &task);
        if due == Due::RemindOnly {
            let missed = missed("The reminder was late, so the API requests weren't sent");
            record(app, &task.id, &missed).await;
            continue;
        }
        if !task.sends_automatically() {
            let reminded = LastRun {
                at: now.timestamp(),
                status: RunStatus::Ok,
                message: summarize(&[]),
                dismissed: false,
            };
            record(app, &task.id, &reminded).await;
            continue;
        }
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let day = alarm.date_naive();
            let late = now.timestamp() - alarm.timestamp() >= REQUEST_GRACE_SECONDS;
            let mut retries = if late { CONNECT_RETRIES } else { 0 };
            let replies = loop {
                let replies = send(&app, &task).await;
                finish(&app, &task, day, &replies).await;
                if retries == 0 || !request::nothing_sent(&replies) {
                    break replies;
                }
                retries -= 1;
                tokio::time::sleep(CONNECT_RETRY_DELAY).await;
                if !still_wanted(&app, &task, day).await {
                    return;
                }
            };
            if replies.iter().any(|reply| !reply.ok) {
                notify(&app, &format!("{} failed", task.name), &summarize(&replies));
            }
        });
    }
    Ok(())
}

/// Marks the alarm as dealt with before it runs, so nothing can run it twice.
async fn claim(pool: &SqlitePool, task: &DailyTask, now: i64) -> Result<bool, String> {
    sqlx::query("UPDATE daily_tasks SET checked_until = ? WHERE id = ? AND checked_until = ?")
        .bind(now)
        .bind(&task.id)
        .bind(task.checked_until)
        .execute(pool)
        .await
        .map(|result| result.rows_affected() == 1)
        .map_err(|error| error.to_string())
}

/// Whether the task is unchanged and not done yet, after waiting for a connection.
async fn still_wanted(app: &AppHandle, task: &DailyTask, day: NaiveDate) -> bool {
    find(&app.state::<SettingsState>().pool, &task.id)
        .await
        .is_ok_and(|saved| {
            saved.enabled
                && saved.action == task.action
                && saved.done_on.as_deref() != Some(day.to_string().as_str())
        })
}

/// Sends the requests, if there are any.
async fn send(app: &AppHandle, task: &DailyTask) -> Vec<Reply> {
    match load_logins(app, &task.action.vault).await {
        Ok(logins) => request::send_all(&task.action.requests, &logins).await,
        Err(message) => vec![Reply::failed(message)],
    }
}

/// Saves how the requests went. If they all worked, the task is done for `day`, which is
/// the alarm's own day even if midnight has passed.
async fn finish(app: &AppHandle, task: &DailyTask, day: NaiveDate, replies: &[Reply]) {
    let worked = replies.iter().all(|reply| reply.ok);
    if worked
        && !replies.is_empty()
        && let Err(error) = mark_done(&app.state::<SettingsState>().pool, &task.id, day).await
    {
        eprintln!("could not mark a daily task as done: {error}");
    }
    let last_run = LastRun {
        at: Local::now().timestamp(),
        status: if worked {
            RunStatus::Ok
        } else {
            RunStatus::Failed
        },
        message: summarize(replies),
        dismissed: false,
    };
    record(app, &task.id, &last_run).await;
}

async fn mark_done(pool: &SqlitePool, id: &str, day: NaiveDate) -> Result<(), String> {
    sqlx::query("UPDATE daily_tasks SET done_on = ? WHERE id = ?")
        .bind(day.to_string())
        .bind(id)
        .execute(pool)
        .await
        .map(|_| ())
        .map_err(|error| error.to_string())
}

async fn dismiss(pool: &SqlitePool, id: &str) -> Result<(), String> {
    // Stays empty for a task that has never run.
    sqlx::query(
        "UPDATE daily_tasks SET last_run = json_set(last_run, '$.dismissed', json('true'))
         WHERE id = ?",
    )
    .bind(id)
    .execute(pool)
    .await
    .map(|_| ())
    .map_err(|error| error.to_string())
}

/// One line about the last request that was sent.
fn summarize(replies: &[Reply]) -> String {
    match replies {
        [] => "Reminder shown".into(),
        [reply] => reply.message.clone(),
        [.., last] if last.ok => format!("All {} requests worked", replies.len()),
        [.., last] => format!("Request {}: {}", replies.len(), last.message),
    }
}

/// Finds the vault credentials the requests name. `known` has the ones that were found
/// when the task was last saved, which may have been renamed since.
async fn resolve(
    app: &AppHandle,
    requests: &[Request],
    known: BTreeMap<String, String>,
) -> Result<BTreeMap<String, String>, String> {
    let names = request::vault_names(requests)?;
    if names.is_empty() {
        return Ok(BTreeMap::new());
    }
    match_names(names, &vault::names(app).await?, &known)
}

fn match_names(
    names: Vec<String>,
    saved: &[(String, String)],
    known: &BTreeMap<String, String>,
) -> Result<BTreeMap<String, String>, String> {
    names
        .into_iter()
        .map(|name| {
            let ids: Vec<_> = saved
                .iter()
                .filter(|(_, saved)| *saved == name)
                .map(|(id, _)| id)
                .collect();
            let id = match ids[..] {
                [id] => id.clone(),
                [] => known
                    .get(&name)
                    .filter(|known| saved.iter().any(|(id, _)| id == *known))
                    .cloned()
                    .ok_or_else(|| format!("\"{name}\" isn't in the vault"))?,
                _ => {
                    return Err(format!(
                        "The vault has more than one \"{name}\". Rename one of them first"
                    ));
                }
            };
            Ok((name, id))
        })
        .collect()
}

async fn load_logins(app: &AppHandle, vault: &BTreeMap<String, String>) -> Result<Logins, String> {
    let mut logins = Logins::new();
    for (name, id) in vault {
        let login = vault::login(app, id)
            .await
            .map_err(|error| format!("Couldn't use \"{name}\" from the vault. {error}"))?;
        logins.insert(name.clone(), login);
    }
    Ok(logins)
}

fn remind(app: &AppHandle, task: &DailyTask) {
    notify(app, &task.name, &format!("Daily task for {}", task.time));
    let volume = settings::chimes(app);
    thread::spawn(move || {
        if let Err(error) = chime::play_alarm(volume) {
            eprintln!("could not play the alarm: {error}");
        }
    });
}

pub fn notify(app: &AppHandle, title: &str, body: &str) {
    if !settings::notifications(app) {
        return;
    }
    let shown = app.notification().builder().title(title).body(body).show();
    if let Err(error) = shown {
        eprintln!("could not show a notification: {error}");
    }
}

async fn record(app: &AppHandle, id: &str, last_run: &LastRun) {
    let saved = sqlx::query("UPDATE daily_tasks SET last_run = ? WHERE id = ?")
        .bind(serde_json::json!(last_run).to_string())
        .bind(id)
        .execute(&app.state::<SettingsState>().pool)
        .await;
    if let Err(error) = saved {
        eprintln!("could not save how a daily task went: {error}");
    }
    let _ = app.emit(CHANGED_EVENT, ());
}

async fn trash(pool: &SqlitePool, id: &str) -> Result<(), String> {
    sqlx::query("UPDATE daily_tasks SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await
        .map(|_| ())
        .map_err(|error| error.to_string())
}

/// Alarms that passed while it was in the trash are not run.
async fn restore(pool: &SqlitePool, id: &str, now: i64) -> Result<(), String> {
    sqlx::query("UPDATE daily_tasks SET deleted_at = NULL, checked_until = ? WHERE id = ?")
        .bind(now)
        .bind(id)
        .execute(pool)
        .await
        .map(|_| ())
        .map_err(|error| error.to_string())
}

/// Every task that isn't in the trash.
async fn list(pool: &SqlitePool) -> Result<Vec<DailyTask>, String> {
    let rows: Vec<Row> = sqlx::query_as(
        "SELECT id, name, time, days, enabled, action, checked_until, done_on, last_run
         FROM daily_tasks WHERE deleted_at IS NULL ORDER BY time, name COLLATE NOCASE",
    )
    .fetch_all(pool)
    .await
    .map_err(|error| error.to_string())?;
    let today = Local::now().date_naive();
    rows.into_iter()
        .map(|row| DailyTask::from_row(row, today))
        .collect()
}

async fn find(pool: &SqlitePool, id: &str) -> Result<DailyTask, String> {
    list(pool)
        .await?
        .into_iter()
        .find(|task| task.id == id)
        .ok_or_else(|| "This task no longer exists".into())
}

async fn save(
    pool: &SqlitePool,
    id: Option<String>,
    draft: Draft,
    vault: BTreeMap<String, String>,
    now: i64,
) -> Result<(), String> {
    let name = draft.name.trim();
    if name.is_empty() {
        return Err("Enter a name".into());
    }
    let time = NaiveTime::parse_from_str(&draft.time, TIME_FORMAT).map_err(|_| "Enter a time")?;
    let days = draft.days & ALL_DAYS;
    if days == 0 {
        return Err("Choose at least one day".into());
    }
    request::validate(&draft.requests)?;
    let action = Action {
        requests: draft.requests,
        auto_send: draft.auto_send,
        send_late: draft.send_late,
        vault,
    };

    // An alarm that has already passed today waits for its next day.
    sqlx::query(
        "INSERT INTO daily_tasks (id, name, time, days, action, checked_until)
         VALUES (COALESCE(?, lower(hex(randomblob(16)))), ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE
         SET name = excluded.name, time = excluded.time, days = excluded.days,
             action = excluded.action, checked_until = excluded.checked_until,
             updated_at = CURRENT_TIMESTAMP",
    )
    .bind(id)
    .bind(name)
    .bind(time.format(TIME_FORMAT).to_string())
    .bind(days)
    .bind(serde_json::to_string(&action).map_err(|error| error.to_string())?)
    .bind(now)
    .execute(pool)
    .await
    .map(|_| ())
    .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use chrono::Utc;

    use super::*;

    const MONDAY: u8 = 1;

    fn requests() -> Vec<Request> {
        serde_json::from_str(
            r#"[{"method":"POST","url":"https://example.com","headers":"","body":""}]"#,
        )
        .unwrap()
    }

    fn reminder() -> Action {
        Action {
            requests: Vec::new(),
            auto_send: true,
            send_late: false,
            vault: BTreeMap::new(),
        }
    }

    fn request() -> Action {
        Action {
            requests: requests(),
            auto_send: true,
            send_late: false,
            vault: BTreeMap::from([("A".into(), "id-a".into())]),
        }
    }

    fn task(action: Action, days: u8, checked_until: &str) -> DailyTask {
        DailyTask {
            id: "a".into(),
            name: "Task".into(),
            time: "09:00".into(),
            days,
            enabled: true,
            action,
            checked_until: at(checked_until).timestamp(),
            done_on: None,
            done_today: false,
            last_run: None,
        }
    }

    /// 2026-06-01 is a Monday.
    fn at(text: &str) -> DateTime<Utc> {
        format!("2026-06-{text}Z").parse().unwrap()
    }

    #[test]
    fn goes_off_once_at_its_time() {
        for action in [reminder(), request()] {
            let mut task = task(action, ALL_DAYS, "01T08:00:00");
            assert_eq!(task.due(&at("01T08:59:59")), Due::No);
            assert_eq!(task.due(&at("01T09:00:00")), Due::Run);
            task.checked_until = at("01T09:00:00").timestamp();
            assert_eq!(task.due(&at("01T09:00:30")), Due::No);
            assert_eq!(task.due(&at("02T08:59:00")), Due::No);
            assert_eq!(task.due(&at("02T09:00:01")), Due::Run);
            task.enabled = false;
            assert_eq!(task.due(&at("02T09:00:01")), Due::No);
        }
    }

    #[test]
    fn only_on_chosen_days() {
        let task = task(request(), MONDAY, "01T10:00:00");
        for day in 2..=7 {
            assert_eq!(task.due(&at(&format!("0{day}T09:00:00"))), Due::No);
        }
        assert_eq!(task.due(&at("08T09:00:00")), Due::Run);
    }

    #[test]
    fn late_requests_are_skipped_but_reminders_wait_for_the_day() {
        let late = task(request(), ALL_DAYS, "01T08:00:00");
        assert_eq!(late.due(&at("01T09:04:59")), Due::Run);
        assert_eq!(late.due(&at("01T09:05:00")), Due::RemindOnly);
        assert_eq!(late.due(&at("02T07:00:00")), Due::Missed);

        // Nothing is sent by itself, so it is only a reminder.
        let mut manual = task(request(), ALL_DAYS, "01T08:00:00");
        manual.action.auto_send = false;
        assert_eq!(manual.due(&at("01T23:59:00")), Due::Run);
        let old: Action = serde_json::from_str(r#"{"requests":[],"vault":{}}"#).unwrap();
        assert!(old.auto_send, "saved before the setting existed");
        assert!(!old.send_late, "saved before the setting existed");

        let mut send_late = task(request(), ALL_DAYS, "01T08:00:00");
        send_late.action.send_late = true;
        assert_eq!(send_late.due(&at("01T10:00:00")), Due::Run);
        assert_eq!(send_late.due(&at("01T23:59:00")), Due::Run);
        assert_eq!(send_late.due(&at("02T07:00:00")), Due::Missed);
        send_late.done_on = Some("2026-06-01".into());
        assert_eq!(send_late.due(&at("01T10:00:00")), Due::No);

        let mut reminder = task(reminder(), ALL_DAYS, "01T08:00:00");
        assert_eq!(reminder.due(&at("01T23:59:00")), Due::Run);
        assert_eq!(reminder.due(&at("02T07:00:00")), Due::Missed);
        reminder.done_on = Some("2026-06-01".into());
        assert_eq!(reminder.due(&at("01T09:00:00")), Due::No);
        assert_eq!(reminder.due(&at("02T09:00:00")), Due::Run);
    }

    #[test]
    fn just_before_midnight_still_runs_after_it() {
        let mut task = task(request(), MONDAY, "01T08:00:00");
        task.time = "23:59".into();
        assert_eq!(task.due(&at("02T00:01:00")), Due::Run);
    }

    #[test]
    fn saves_edits_and_claims_once() {
        tauri::async_runtime::block_on(async {
            let pool = sqlx::sqlite::SqlitePoolOptions::new()
                .max_connections(1)
                .connect("sqlite::memory:")
                .await
                .unwrap();
            for sql in [
                include_str!("../migrations/0003_create_notes.sql"),
                include_str!("../migrations/0004_create_todos.sql"),
                include_str!("../migrations/0005_create_daily_tasks.sql"),
                include_str!("../migrations/0008_add_trash.sql"),
            ] {
                sqlx::raw_sql(sql).execute(&pool).await.unwrap();
            }
            let draft = |name: &str, time: &str, days| Draft {
                name: name.into(),
                time: time.into(),
                days,
                requests: requests(),
                auto_send: true,
                send_late: false,
            };
            let vault = || request().vault;

            for wrong in [
                draft(" ", "09:00", 1),
                draft("A", "25:00", 1),
                draft("A", "09:00", 0),
            ] {
                assert!(save(&pool, None, wrong, vault(), 1).await.is_err());
            }
            save(&pool, None, draft(" B ", "10:00", 1), vault(), 1)
                .await
                .unwrap();
            save(&pool, None, draft("A", "09:00", ALL_DAYS), vault(), 1)
                .await
                .unwrap();
            let tasks = list(&pool).await.unwrap();
            assert_eq!([&tasks[0].name, &tasks[1].name], ["A", "B"]);
            assert_eq!(tasks[0].action, request());

            let id = tasks[0].id.clone();
            save(&pool, Some(id), draft("C", "11:00", 1), vault(), 5)
                .await
                .unwrap();
            let tasks = list(&pool).await.unwrap();
            assert_eq!(tasks.len(), 2);
            assert_eq!((tasks[1].name.as_str(), tasks[1].checked_until), ("C", 5));

            trash(&pool, &tasks[0].id).await.unwrap();
            assert_eq!(list(&pool).await.unwrap().len(), 1);
            assert!(find(&pool, &tasks[0].id).await.is_err());
            restore(&pool, &tasks[0].id, 7).await.unwrap();
            let restored = find(&pool, &tasks[0].id).await.unwrap();
            assert_eq!((restored.name.as_str(), restored.checked_until), ("B", 7));

            assert!(claim(&pool, &tasks[1], 9).await.unwrap());
            assert!(!claim(&pool, &tasks[1], 9).await.unwrap());

            let today = Local::now().date_naive();
            for (day, done) in [(today.pred_opt().unwrap(), false), (today, true)] {
                mark_done(&pool, &tasks[1].id, day).await.unwrap();
                let tasks = list(&pool).await.unwrap();
                assert_eq!((tasks[0].done_today, tasks[1].done_today), (false, done));
            }

            let id = &tasks[1].id;
            dismiss(&pool, id).await.unwrap();
            assert!(find(&pool, id).await.unwrap().last_run.is_none());
            sqlx::query("UPDATE daily_tasks SET last_run = ? WHERE id = ?")
                .bind(r#"{"at":1,"status":"failed","message":"saved by an older version"}"#)
                .bind(id)
                .execute(&pool)
                .await
                .unwrap();
            for dismissed in [false, true] {
                let run = find(&pool, id).await.unwrap().last_run.unwrap();
                assert_eq!((run.status, run.dismissed), (RunStatus::Failed, dismissed));
                dismiss(&pool, id).await.unwrap();
            }
        });
    }

    #[test]
    fn finds_vault_credentials_by_name_even_after_a_rename() {
        let saved = |names: &[(&str, &str)]| {
            names
                .iter()
                .map(|(id, name)| (id.to_string(), name.to_string()))
                .collect::<Vec<_>>()
        };
        let known = request().vault;
        fn find(
            saved: &[(String, String)],
            known: &BTreeMap<String, String>,
        ) -> Result<BTreeMap<String, String>, String> {
            match_names(vec!["A".into()], saved, known)
        }

        let vault = find(&saved(&[("id-a", "A"), ("id-b", "B")]), &BTreeMap::new());
        assert_eq!(vault.unwrap(), known);
        assert_eq!(find(&saved(&[("id-a", "New")]), &known).unwrap(), known);
        assert!(find(&saved(&[("id-b", "B")]), &known).is_err(), "deleted");
        assert!(find(&saved(&[("1", "A"), ("2", "A")]), &known).is_err());
    }
}
