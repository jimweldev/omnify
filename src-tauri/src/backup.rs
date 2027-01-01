pub mod auto;

use std::{
    fs, io,
    path::{Path, PathBuf},
    thread,
    time::Duration,
};

use sqlx::SqlitePool;
use tauri::{AppHandle, Manager, Runtime, State, WebviewWindow, plugin::TauriPlugin};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

use crate::{db, settings::SettingsState, window};

/// A checked backup, waiting to replace the database at the next start.
const PENDING_FILE: &str = "omnify.restore.db";
/// The data as it was just before the last restore.
const SAFETY_FILE: &str = "omnify.before-restore.db";

/// Returns the path of the backup, or `None` if the user cancelled.
#[tauri::command]
pub async fn backup_database(
    window: WebviewWindow,
    state: State<'_, SettingsState>,
) -> Result<Option<String>, String> {
    let today = chrono::Local::now().format("%Y-%m-%d");
    let Some(target) = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Back up Omnify")
        .set_file_name(format!("omnify-backup-{today}.db"))
        .add_filter("Omnify backup", &["db"])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let target = target.into_path().map_err(|error| error.to_string())?;
    if let Ok(dir) = window.path().app_config_dir()
        && target.parent() == Some(dir.as_path())
    {
        return Err("Choose a folder outside Omnify's own data folder".into());
    }

    export(&state.pool, &target).await?;
    Ok(Some(target.display().to_string()))
}

/// Restarts Omnify with the chosen backup. Returns only if the user cancelled.
#[tauri::command]
pub async fn restore_database(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, SettingsState>,
) -> Result<(), String> {
    let Some(source) = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Restore Omnify")
        .add_filter("Omnify backup", &["db"])
        .blocking_pick_file()
    else {
        return Ok(());
    };
    let source = source.into_path().map_err(|error| error.to_string())?;
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?;

    // Check a copy, so the chosen file is never modified.
    let copy = dir.join("omnify.restore.partial");
    fs::copy(&source, &copy).map_err(|error| error.to_string())?;
    if let Err(error) = check(&copy).await {
        let _ = fs::remove_file(&copy);
        return Err(error);
    }

    let confirmed = window
        .dialog()
        .message(
            "This replaces everything in Omnify with the data in this backup, \
             then restarts Omnify.",
        )
        .title("Restore this backup?")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Restore and restart".into(),
            "Cancel".into(),
        ))
        .parent(&window)
        .blocking_show();
    if !confirmed {
        let _ = fs::remove_file(&copy);
        return Ok(());
    }

    export(&state.pool, &dir.join(SAFETY_FILE)).await?;
    fs::rename(&copy, dir.join(PENDING_FILE)).map_err(|error| error.to_string())?;
    window::set_show_on_next_start(app.clone(), true)?;
    app.restart()
}

/// Swaps in a pending restore. Must be registered after the single-instance plugin
/// and before the SQL plugin, which opens the database.
pub fn restore_plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("restore")
        .setup(|app, _| {
            apply_pending(&app.path().app_config_dir()?);
            Ok(())
        })
        .build()
}

fn apply_pending(dir: &Path) {
    let pending = dir.join(PENDING_FILE);
    if !pending.exists() {
        return;
    }
    // The previous process may need a moment to let go of the database.
    for _ in 0..50 {
        if replace_database(dir, &pending).is_ok() {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
    // Drop it: applying it at some later start would discard newer data.
    eprintln!("could not restore the backup; keeping the current data");
    let _ = fs::remove_file(pending);
}

fn replace_database(dir: &Path, pending: &Path) -> io::Result<()> {
    let database = dir.join(db::DB_FILE);
    for suffix in ["-wal", "-shm"] {
        remove_if_exists(&with_suffix(&database, suffix))?;
    }
    fs::rename(pending, database)
}

/// Writes a consistent copy of the live database, replacing `target` only on success.
async fn export(pool: &SqlitePool, target: &Path) -> Result<(), String> {
    let partial = with_suffix(target, ".partial");
    remove_if_exists(&partial).map_err(|error| error.to_string())?;
    sqlx::query("VACUUM INTO ?")
        .bind(partial.to_string_lossy().into_owned())
        .execute(pool)
        .await
        .map_err(|error| error.to_string())?;
    fs::rename(&partial, target).map_err(|error| error.to_string())
}

async fn check(path: &Path) -> Result<(), String> {
    const INVALID: &str = "That file isn't an Omnify backup, or it is damaged";

    let pool = db::open(path).await.map_err(|_| INVALID)?;
    let result = async {
        let integrity: String = sqlx::query_scalar("PRAGMA integrity_check")
            .fetch_one(&pool)
            .await?;
        let version: Option<i64> =
            sqlx::query_scalar("SELECT MAX(version) FROM _sqlx_migrations WHERE success")
                .fetch_one(&pool)
                .await?;
        sqlx::query("SELECT key, value FROM settings LIMIT 1")
            .fetch_optional(&pool)
            .await?;
        Ok::<_, sqlx::Error>((integrity, version))
    }
    .await;
    pool.close().await;

    match result {
        Ok((integrity, Some(version))) if integrity == "ok" => {
            if version > db::latest_version() {
                return Err("That backup is from a newer version of Omnify. Update first.".into());
            }
            Ok(())
        }
        _ => Err(INVALID.into()),
    }
}

pub fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(suffix);
    name.into()
}

fn remove_if_exists(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    pub fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("omnify-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    pub async fn create(path: &Path, version: i64, theme: &str) -> SqlitePool {
        fs::write(path, "").unwrap();
        let pool = db::open(path).await.unwrap();
        for sql in [
            "PRAGMA journal_mode = WAL",
            "CREATE TABLE _sqlx_migrations (version BIGINT PRIMARY KEY, success BOOLEAN)",
            include_str!("../migrations/0001_create_settings.sql"),
        ] {
            sqlx::query(sql).execute(&pool).await.unwrap();
        }
        sqlx::query("INSERT INTO _sqlx_migrations VALUES (?, TRUE)")
            .bind(version)
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO settings (key, value) VALUES ('theme', ?)")
            .bind(theme)
            .execute(&pool)
            .await
            .unwrap();
        pool
    }

    async fn theme(path: &Path) -> String {
        let pool = db::open(path).await.unwrap();
        let value = sqlx::query_scalar("SELECT value FROM settings WHERE key = 'theme'")
            .fetch_one(&pool)
            .await
            .unwrap();
        pool.close().await;
        value
    }

    #[test]
    fn backup_restores_the_old_data() {
        tauri::async_runtime::block_on(async {
            let dir = temp_dir("round-trip");
            let live = dir.join(db::DB_FILE);
            let backup = dir.join("backup.db");
            fs::write(&backup, "an older file that gets replaced").unwrap();

            let pool = create(&live, db::latest_version(), "light").await;
            export(&pool, &backup).await.unwrap();
            sqlx::query("UPDATE settings SET value = 'dark'")
                .execute(&pool)
                .await
                .unwrap();
            pool.close().await;
            assert_eq!(theme(&live).await, "dark");

            check(&backup).await.unwrap();
            fs::copy(&backup, dir.join(PENDING_FILE)).unwrap();
            apply_pending(&dir);

            assert_eq!(theme(&live).await, "light");
            assert!(!dir.join(PENDING_FILE).exists());
            fs::remove_dir_all(dir).unwrap();
        });
    }

    #[test]
    fn rejects_files_that_are_not_usable_backups() {
        tauri::async_runtime::block_on(async {
            let dir = temp_dir("invalid");
            let text = dir.join("text.db");
            fs::write(&text, "not a database, just some text in a file").unwrap();
            assert!(check(&text).await.is_err());

            let empty = dir.join("empty.db");
            fs::write(&empty, "").unwrap();
            assert!(check(&empty).await.is_err());

            let newer = dir.join("newer.db");
            create(&newer, db::latest_version() + 1, "light")
                .await
                .close()
                .await;
            assert!(check(&newer).await.unwrap_err().contains("newer version"));
            fs::remove_dir_all(dir).unwrap();
        });
    }
}
