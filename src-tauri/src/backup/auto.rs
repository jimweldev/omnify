//! Saves a backup once a day and keeps the newest ones.

use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::Mutex,
    thread,
    time::{Duration, UNIX_EPOCH},
};

use chrono::{Local, NaiveDate};
use serde::Serialize;
use sqlx::SqlitePool;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use super::{export, remove_if_exists};
use crate::settings::{self, SettingsState};

/// Tells the page that a backup was saved or failed.
const CHANGED_EVENT: &str = "backup-changed";
const ENABLED_KEY: &str = "backup.auto";
const FOLDER_KEY: &str = "backup.folder";
/// Inside Omnify's data folder, until the user chooses another one.
const DEFAULT_FOLDER: &str = "backups";
const KEPT: usize = 7;
const FIRST_CHECK: Duration = Duration::from_secs(20);
const CHECK_INTERVAL: Duration = Duration::from_secs(5 * 60);

/// Development must not take the place of the installed app's backups.
const PREFIX: &str = if cfg!(debug_assertions) {
    "omnify-dev-auto-"
} else {
    "omnify-auto-"
};

#[derive(Default)]
pub struct AutoBackup {
    error: Mutex<Option<String>>,
    /// Held while saving, so two backups never write the same file.
    saving: tauri::async_runtime::Mutex<()>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    enabled: bool,
    folder: String,
    is_default_folder: bool,
    /// Unix milliseconds of the newest backup in the folder.
    last_saved: Option<u64>,
    error: Option<String>,
}

pub fn start(app: AppHandle) {
    app.manage(AutoBackup::default());
    thread::spawn(move || {
        thread::sleep(FIRST_CHECK);
        loop {
            tauri::async_runtime::block_on(run(&app));
            thread::sleep(CHECK_INTERVAL);
        }
    });
}

#[tauri::command]
pub async fn auto_backup_status(app: AppHandle) -> Result<Status, String> {
    let pool = &app.state::<SettingsState>().pool;
    let (folder, is_default_folder) = folder(&app, pool).await?;
    Ok(Status {
        enabled: enabled(pool).await?,
        last_saved: last_saved(&folder),
        folder: folder.display().to_string(),
        is_default_folder,
        error: app.state::<AutoBackup>().error.lock().unwrap().clone(),
    })
}

/// Switching it on also saves today's backup, if there is none yet.
#[tauri::command]
pub async fn set_auto_backup(
    app: AppHandle,
    state: State<'_, SettingsState>,
    enabled: bool,
) -> Result<(), String> {
    settings::write(&state.pool, ENABLED_KEY, &enabled.to_string())
        .await
        .map_err(|error| error.to_string())?;
    run(&app).await;
    Ok(())
}

/// Saves today's backup in the chosen folder before switching to it, so a folder that
/// can't be written to is never used. Older backups stay where they are.
#[tauri::command]
pub async fn choose_backup_folder(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, SettingsState>,
) -> Result<(), String> {
    let Some(folder) = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Choose a folder for automatic backups")
        .blocking_pick_folder()
    else {
        return Ok(());
    };
    let folder = folder.into_path().map_err(|error| error.to_string())?;
    {
        let auto = app.state::<AutoBackup>();
        let _saving = auto.saving.lock().await;
        save(&state.pool, &folder, Local::now().date_naive())
            .await
            .map_err(|error| format!("Couldn't save a backup in that folder: {error}"))?;
        settings::write(&state.pool, FOLDER_KEY, &folder.to_string_lossy())
            .await
            .map_err(|error| error.to_string())?;
    }
    run(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn open_backup_folder(app: AppHandle) -> Result<(), String> {
    let (folder, is_default) = folder(&app, &app.state::<SettingsState>().pool).await?;
    if is_default {
        fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    }
    tauri_plugin_opener::open_path(folder, None::<&str>).map_err(|error| error.to_string())
}

/// Saves today's backup if it is missing, and remembers what went wrong.
async fn run(app: &AppHandle) {
    let auto = app.state::<AutoBackup>();
    let _saving = auto.saving.lock().await;
    let result = async {
        let pool = &app.state::<SettingsState>().pool;
        if !enabled(pool).await? {
            return Ok(false);
        }
        let (folder, is_default) = folder(app, pool).await?;
        if is_default {
            fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
        } else if !folder.is_dir() {
            return Err(format!("The folder {} can't be found", folder.display()));
        }
        save(pool, &folder, Local::now().date_naive()).await
    }
    .await;

    let saved = result.as_ref().is_ok_and(|saved| *saved);
    let error = result.err();
    let changed = {
        let mut current = auto.error.lock().unwrap();
        let changed = *current != error;
        *current = error;
        changed
    };
    if saved || changed {
        let _ = app.emit(CHANGED_EVENT, ());
    }
}

async fn enabled(pool: &SqlitePool) -> Result<bool, String> {
    let saved = settings::read(pool, ENABLED_KEY)
        .await
        .map_err(|error| error.to_string())?;
    Ok(saved.as_deref() != Some("false"))
}

/// Also returns whether it is the default one.
async fn folder(app: &AppHandle, pool: &SqlitePool) -> Result<(PathBuf, bool), String> {
    let chosen = settings::read(pool, FOLDER_KEY)
        .await
        .map_err(|error| error.to_string())?;
    if let Some(folder) = chosen {
        return Ok((folder.into(), false));
    }
    let data = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?;
    Ok((data.join(DEFAULT_FOLDER), true))
}

/// Returns false if there already is a backup for the day.
async fn save(pool: &SqlitePool, folder: &Path, day: NaiveDate) -> Result<bool, String> {
    let target = folder.join(format!("{PREFIX}{day}.db"));
    if target.exists() {
        return Ok(false);
    }
    export(pool, &target).await?;
    // The backup itself is fine, and the next one tries again.
    if let Err(error) = remove_old(folder) {
        eprintln!("could not remove old backups: {error}");
    }
    Ok(true)
}

/// The automatic backups in a folder, oldest first. Ignores every other file.
fn backups(folder: &Path) -> io::Result<Vec<PathBuf>> {
    let mut found = Vec::new();
    for entry in fs::read_dir(folder)? {
        let path = entry?.path();
        let day = path
            .file_name()
            .and_then(|name| name.to_str())
            .and_then(|name| name.strip_prefix(PREFIX)?.strip_suffix(".db"))
            .and_then(|day| day.parse::<NaiveDate>().ok());
        if let Some(day) = day {
            found.push((day, path));
        }
    }
    found.sort();
    Ok(found.into_iter().map(|(_, path)| path).collect())
}

fn remove_old(folder: &Path) -> io::Result<()> {
    let found = backups(folder)?;
    for path in &found[..found.len().saturating_sub(KEPT)] {
        remove_if_exists(path)?;
    }
    Ok(())
}

fn last_saved(folder: &Path) -> Option<u64> {
    let newest = backups(folder).ok()?.pop()?;
    let modified = fs::metadata(newest).ok()?.modified().ok()?;
    let elapsed = modified.duration_since(UNIX_EPOCH).ok()?;
    elapsed.as_millis().try_into().ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        backup::{
            check,
            tests::{create, temp_dir},
        },
        db,
    };

    #[test]
    fn saves_once_a_day_and_keeps_the_newest() {
        tauri::async_runtime::block_on(async {
            let dir = temp_dir("auto");
            let folder = dir.join("backups");
            fs::create_dir(&folder).unwrap();
            let others = [
                "omnify-backup-2020-01-01.db",
                "omnify-auto-notes.db",
                "a.txt",
            ];
            for name in others {
                fs::write(folder.join(name), "mine").unwrap();
            }
            let pool = create(&dir.join(db::DB_FILE), db::latest_version(), "light").await;

            let first: NaiveDate = "2026-12-28".parse().unwrap();
            for day in first.iter_days().take(10) {
                assert!(save(&pool, &folder, day).await.unwrap());
                assert!(!save(&pool, &folder, day).await.unwrap(), "only once");
            }

            let kept = backups(&folder).unwrap();
            assert_eq!(kept.len(), KEPT);
            assert!(kept[0].ends_with(format!("{PREFIX}2026-12-31.db")));
            assert!(kept[6].ends_with(format!("{PREFIX}2027-01-06.db")));
            assert!(last_saved(&folder).is_some());
            check(&kept[6]).await.unwrap();
            for name in others {
                assert!(folder.join(name).exists(), "{name} was removed");
            }

            assert!(save(&pool, &dir.join("missing"), first).await.is_err());
            pool.close().await;
            fs::remove_dir_all(dir).unwrap();
        });
    }
}
