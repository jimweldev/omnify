//! SQLite database for omnify, via tauri-plugin-sql.
//!
//! The file lives in the app's config directory
//! (%APPDATA%\com.jimweldev.omnify\omnify.db on Windows).
//! Migrations run automatically when the frontend first loads the database.
//!
//! Never edit a migration's SQL once it has run anywhere, not even its
//! whitespace or comments: the database stores a checksum of the exact text and
//! refuses to start if it changes ("migration N was previously applied but has
//! been modified"). Add a new version instead. Each migration's SQL is kept in
//! its own constant below so reformatting `migrations()` can't touch it.

use tauri_plugin_sql::{Migration, MigrationKind};

/// Must match `DB_URL` in src/lib/db.ts.
pub const DB_URL: &str = "sqlite:omnify.db";

// Applied in the wild: do not change a single character.
const MIGRATION_1_CREATE_NOTES: &str = "
            CREATE TABLE notes (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                title      TEXT    NOT NULL DEFAULT '',
                -- Rich text from the editor, as HTML.
                content    TEXT    NOT NULL DEFAULT '',
                -- Plain-text copy of content, for the list preview and search.
                text       TEXT    NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL, -- unix ms
                updated_at INTEGER NOT NULL  -- unix ms
            );
            CREATE INDEX idx_notes_updated_at ON notes (updated_at DESC);
        ";

const MIGRATION_2_CREATE_SECTIONS: &str = "
                CREATE TABLE sections (
                    id         INTEGER PRIMARY KEY AUTOINCREMENT,
                    name       TEXT    NOT NULL,
                    created_at INTEGER NOT NULL -- unix ms
                );
                -- NULL means the note isn't in a section.
                ALTER TABLE notes
                    ADD COLUMN section_id INTEGER REFERENCES sections (id) ON DELETE SET NULL;
                CREATE INDEX idx_notes_section_id ON notes (section_id);
            ";

const MIGRATION_3_PIN_SECTIONS: &str = "
                -- 1 keeps the section at the top of the list.
                ALTER TABLE sections ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
            ";

/// Sections: drop pinning, add a manual order. Notes: add pinning.
const MIGRATION_4_SECTION_ORDER_NOTE_PINS: &str = "
    -- Start the manual order from what the list showed: pinned first, then A-Z.
    ALTER TABLE sections ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
    UPDATE sections SET position = (
        SELECT COUNT(*) FROM sections AS other
         WHERE other.pinned > sections.pinned
            OR (other.pinned = sections.pinned
                AND (other.name COLLATE NOCASE < sections.name COLLATE NOCASE
                     OR (other.name COLLATE NOCASE = sections.name COLLATE NOCASE
                         AND other.id < sections.id)))
    );
    ALTER TABLE sections DROP COLUMN pinned;
    -- 1 keeps the note at the top of its list.
    ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
";

/// Daily tasks, each with a phone-style alarm.
const MIGRATION_5_CREATE_TASKS: &str = "
    CREATE TABLE tasks (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        title      TEXT    NOT NULL,
        minute     INTEGER NOT NULL,           -- minutes after midnight, 0-1439
        days       INTEGER NOT NULL DEFAULT 127, -- bit 0 = Sunday ... bit 6 = Saturday; 0 = once
        enabled    INTEGER NOT NULL DEFAULT 1, -- alarm on/off
        done_on    TEXT,                       -- local date (YYYY-MM-DD) last marked done
        created_at INTEGER NOT NULL            -- unix ms
    );
";

/// One-off to-dos (as opposed to the repeating daily tasks).
const MIGRATION_6_CREATE_TODOS: &str = "
    CREATE TABLE todos (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        title        TEXT    NOT NULL,
        done         INTEGER NOT NULL DEFAULT 0,
        due_on       TEXT,              -- local date (YYYY-MM-DD), optional
        position     INTEGER NOT NULL,  -- manual order, 0 first
        created_at   INTEGER NOT NULL,  -- unix ms
        completed_at INTEGER            -- unix ms
    );
";

/// Todos move between board columns: todo, in_progress, done.
/// `done` is kept in step (1 when status is done).
const MIGRATION_7_TODO_STATUS: &str = "
    ALTER TABLE todos ADD COLUMN status TEXT NOT NULL DEFAULT 'todo';
    UPDATE todos SET status = 'done' WHERE done = 1;
";

/// Secrets for the Vault screen. `secret` and `notes` hold base64 text
/// encrypted with Windows DPAPI (see vault.rs), never plain text.
const MIGRATION_8_CREATE_VAULT: &str = "
    CREATE TABLE vault_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL DEFAULT 'password',
        title TEXT NOT NULL,
        username TEXT,
        url TEXT,
        secret TEXT NOT NULL,
        notes TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    );
";

pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_notes",
            sql: MIGRATION_1_CREATE_NOTES,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_sections",
            sql: MIGRATION_2_CREATE_SECTIONS,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "pin_sections",
            sql: MIGRATION_3_PIN_SECTIONS,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "section_order_note_pins",
            sql: MIGRATION_4_SECTION_ORDER_NOTE_PINS,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "create_tasks",
            sql: MIGRATION_5_CREATE_TASKS,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "create_todos",
            sql: MIGRATION_6_CREATE_TODOS,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "todo_status",
            sql: MIGRATION_7_TODO_STATUS,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "create_vault",
            sql: MIGRATION_8_CREATE_VAULT,
            kind: MigrationKind::Up,
        },
    ]
}
