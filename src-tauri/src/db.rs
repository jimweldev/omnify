use tauri_plugin_sql::{Migration, MigrationKind};

/// Must match `plugins.sql.preload` in tauri.conf.json and `DB_URL` in src/lib/db.ts.
pub const DB_URL: &str = "sqlite:omnify.db";

pub fn migrations() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "create_settings",
        sql: include_str!("../migrations/0001_create_settings.sql"),
        kind: MigrationKind::Up,
    }]
}
