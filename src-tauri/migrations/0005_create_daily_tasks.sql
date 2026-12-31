CREATE TABLE daily_tasks (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    -- Local time, HH:MM.
    time TEXT NOT NULL,
    -- One bit per weekday. Bit 0 is Monday, bit 6 is Sunday.
    days INTEGER NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    -- JSON: a reminder or an API request.
    action TEXT NOT NULL,
    -- Unix seconds. Alarms up to this moment have been dealt with and must not run again.
    checked_until INTEGER NOT NULL,
    -- The local date (YYYY-MM-DD) it was last marked as done.
    done_on TEXT,
    -- JSON: when it last ran and how that went.
    last_run TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
