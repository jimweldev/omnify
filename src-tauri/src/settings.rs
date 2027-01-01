use std::sync::{
    Mutex,
    atomic::{AtomicBool, Ordering},
};

use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use tauri::{AppHandle, Manager, State, Theme as WindowTheme, window::Color};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

use crate::{
    chime::{self, ChimeSettings},
    pomodoro::Phase,
    window::MaximizeOnFirstShow,
};

const THEME_KEY: &str = "theme";
const CHIMES_KEY: &str = "pomodoro.chimes";
const NOTIFICATIONS_KEY: &str = "notifications";
const START_MAXIMIZED_KEY: &str = "window.start_maximized";
const SHORTCUT_KEY: &str = "shortcut.open";
const DEFAULT_SHORTCUT: &str = "Ctrl+Shift+Space";

/// A debug build must not register itself to start with the computer.
const AUTOSTART_SUPPORTED: bool = !cfg!(debug_assertions);

#[derive(Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    #[default]
    Light,
    Dark,
}

impl Theme {
    fn as_str(self) -> &'static str {
        match self {
            Theme::Light => "light",
            Theme::Dark => "dark",
        }
    }

    fn parse(value: &str) -> Self {
        if value == "dark" {
            Theme::Dark
        } else {
            Theme::Light
        }
    }
}

struct ActiveShortcut {
    keys: String,
    error: Option<String>,
}

pub struct SettingsState {
    pub pool: SqlitePool,
    chimes: Mutex<ChimeSettings>,
    notifications: AtomicBool,
    shortcut: Mutex<ActiveShortcut>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    theme: Theme,
    chimes: ChimeSettings,
    shortcut: String,
    default_shortcut: &'static str,
    shortcut_error: Option<String>,
    autostart: bool,
    autostart_supported: bool,
    start_maximized: bool,
    notifications: bool,
}

/// Applies the saved settings. Runs before the window is shown.
pub fn init(app: &AppHandle, pool: SqlitePool) -> sqlx::Result<()> {
    let (theme, chimes, keys, maximized, notifications) = tauri::async_runtime::block_on(async {
        Ok::<_, sqlx::Error>((
            read(&pool, THEME_KEY).await?,
            read(&pool, CHIMES_KEY).await?,
            read(&pool, SHORTCUT_KEY).await?,
            read_start_maximized(&pool).await?,
            read(&pool, NOTIFICATIONS_KEY).await?,
        ))
    })?;

    apply_theme(app, theme.as_deref().map(Theme::parse).unwrap_or_default());

    app.manage(MaximizeOnFirstShow(maximized.into()));

    let keys = keys.unwrap_or_else(|| DEFAULT_SHORTCUT.into());
    let error = register_shortcut(app, &keys).err();
    app.manage(SettingsState {
        pool,
        chimes: Mutex::new(
            chimes
                .and_then(|json| serde_json::from_str(&json).ok())
                .unwrap_or_default(),
        ),
        notifications: (notifications.as_deref() != Some("false")).into(),
        shortcut: Mutex::new(ActiveShortcut { keys, error }),
    });
    Ok(())
}

#[tauri::command]
pub async fn get_settings(
    app: AppHandle,
    state: State<'_, SettingsState>,
) -> Result<Settings, String> {
    let theme = read(&state.pool, THEME_KEY)
        .await
        .map_err(|error| error.to_string())?;
    let start_maximized = read_start_maximized(&state.pool)
        .await
        .map_err(|error| error.to_string())?;
    let shortcut = state.shortcut.lock().unwrap();
    Ok(Settings {
        theme: theme.as_deref().map(Theme::parse).unwrap_or_default(),
        chimes: *state.chimes.lock().unwrap(),
        shortcut: shortcut.keys.clone(),
        default_shortcut: DEFAULT_SHORTCUT,
        shortcut_error: shortcut.error.clone(),
        autostart: AUTOSTART_SUPPORTED && app.autolaunch().is_enabled().unwrap_or(false),
        autostart_supported: AUTOSTART_SUPPORTED,
        start_maximized,
        notifications: notifications(&app),
    })
}

#[tauri::command]
pub async fn set_theme(
    app: AppHandle,
    state: State<'_, SettingsState>,
    theme: Theme,
) -> Result<(), String> {
    write(&state.pool, THEME_KEY, theme.as_str())
        .await
        .map_err(|error| error.to_string())?;
    apply_theme(&app, theme);
    Ok(())
}

#[tauri::command]
pub async fn set_shortcut(
    app: AppHandle,
    state: State<'_, SettingsState>,
    keys: String,
) -> Result<(), String> {
    let previous = {
        let active = state.shortcut.lock().unwrap();
        active.error.is_none().then(|| active.keys.clone())
    };

    if let Some(previous) = &previous {
        let _ = app.global_shortcut().unregister(previous.as_str());
    }
    if let Err(error) = register_shortcut(&app, &keys) {
        // Keep the shortcut that worked.
        if let Some(previous) = &previous {
            let _ = register_shortcut(&app, previous);
        }
        return Err(error);
    }

    *state.shortcut.lock().unwrap() = ActiveShortcut {
        keys: keys.clone(),
        error: None,
    };
    write(&state.pool, SHORTCUT_KEY, &keys)
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn set_autostart(app: AppHandle, enabled: bool) -> Result<(), String> {
    if !AUTOSTART_SUPPORTED {
        return Err("Not available in development builds".into());
    }
    let autostart = app.autolaunch();
    if enabled {
        autostart.enable()
    } else {
        autostart.disable()
    }
    .map_err(|error| error.to_string())
}

/// Used the next time Omnify starts.
#[tauri::command]
pub async fn set_start_maximized(
    state: State<'_, SettingsState>,
    enabled: bool,
) -> Result<(), String> {
    write(&state.pool, START_MAXIMIZED_KEY, &enabled.to_string())
        .await
        .map_err(|error| error.to_string())
}

/// Whether to show desktop notifications. On unless the user switched them off.
pub fn notifications(app: &AppHandle) -> bool {
    app.state::<SettingsState>()
        .notifications
        .load(Ordering::Relaxed)
}

#[tauri::command]
pub async fn set_notifications(
    state: State<'_, SettingsState>,
    enabled: bool,
) -> Result<(), String> {
    write(&state.pool, NOTIFICATIONS_KEY, &enabled.to_string())
        .await
        .map_err(|error| error.to_string())?;
    state.notifications.store(enabled, Ordering::Relaxed);
    Ok(())
}

pub fn chimes(app: &AppHandle) -> ChimeSettings {
    *app.state::<SettingsState>().chimes.lock().unwrap()
}

#[tauri::command]
pub async fn set_chimes(
    state: State<'_, SettingsState>,
    chimes: ChimeSettings,
) -> Result<(), String> {
    let json = serde_json::to_string(&chimes).map_err(|error| error.to_string())?;
    write(&state.pool, CHIMES_KEY, &json)
        .await
        .map_err(|error| error.to_string())?;
    *state.chimes.lock().unwrap() = chimes;
    Ok(())
}

/// Lets the user hear a chime from Settings, also when it is switched off.
#[tauri::command]
pub async fn preview_chime(app: AppHandle, phase: Phase) -> Result<(), String> {
    let chimes = chimes(&app);
    tauri::async_runtime::spawn_blocking(move || chime::play(phase, chimes))
        .await
        .map_err(|error| error.to_string())?
}

fn apply_theme(app: &AppHandle, theme: Theme) {
    let (window_theme, background) = match theme {
        Theme::Light => (WindowTheme::Light, Color(26, 32, 39, 255)),
        Theme::Dark => (WindowTheme::Dark, Color(15, 18, 21, 255)),
    };
    app.set_theme(Some(window_theme));
    // Avoids a flash of the wrong colour while the page loads. Matches --frame in index.css.
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_background_color(Some(background));
    }
}

fn register_shortcut(app: &AppHandle, keys: &str) -> Result<(), String> {
    let shortcut: Shortcut = keys
        .parse()
        .map_err(|_| format!("{keys} can't be used as a shortcut"))?;
    app.global_shortcut()
        .register(shortcut)
        .map_err(|_| format!("{keys} is already used by another app"))
}

async fn read_start_maximized(pool: &SqlitePool) -> sqlx::Result<bool> {
    let saved = read(pool, START_MAXIMIZED_KEY).await?;
    Ok(saved.as_deref() == Some("true"))
}

pub async fn read(pool: &SqlitePool, key: &str) -> sqlx::Result<Option<String>> {
    sqlx::query_scalar("SELECT value FROM settings WHERE key = ?")
        .bind(key)
        .fetch_optional(pool)
        .await
}

pub async fn write(pool: &SqlitePool, key: &str, value: &str) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
    )
    .bind(key)
    .bind(value)
    .execute(pool)
    .await
    .map(|_| ())
}
