use std::path::Path;

use sqlx::{
    SqlitePool,
    sqlite::{SqliteConnectOptions, SqlitePoolOptions},
};
use tauri_plugin_sql::{Migration, MigrationKind};

/// Must match `plugins.sql.preload` in tauri.conf.json and `DB_URL` in src/lib/db.ts.
pub const DB_URL: &str = "sqlite:omnify.db";
pub const DB_FILE: &str = "omnify.db";

pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_settings",
            sql: include_str!("../migrations/0001_create_settings.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_vault_items",
            sql: include_str!("../migrations/0002_create_vault_items.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "create_notes",
            sql: include_str!("../migrations/0003_create_notes.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "create_todos",
            sql: include_str!("../migrations/0004_create_todos.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "create_daily_tasks",
            sql: include_str!("../migrations/0005_create_daily_tasks.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "organize_notes",
            sql: include_str!("../migrations/0006_organize_notes.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "create_note_images",
            sql: include_str!("../migrations/0007_create_note_images.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "add_trash",
            sql: include_str!("../migrations/0008_add_trash.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "create_family",
            sql: include_str!("../migrations/0009_create_family.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "create_chess_games",
            sql: include_str!("../migrations/0010_create_chess_games.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "add_chess_clocks",
            sql: include_str!("../migrations/0011_add_chess_clocks.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "add_chess_bots",
            sql: include_str!("../migrations/0012_add_chess_bots.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

pub fn latest_version() -> i64 {
    migrations().iter().map(|m| m.version).max().unwrap_or(0)
}

/// Opens an existing database. The SQL plugin creates and migrates the app's own.
pub async fn open(path: &Path) -> sqlx::Result<SqlitePool> {
    SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(SqliteConnectOptions::new().filename(path))
        .await
}
