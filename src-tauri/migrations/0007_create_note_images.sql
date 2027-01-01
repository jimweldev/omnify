-- Notes refer to these by id. Kept apart, so saving a note doesn't save its images again.
CREATE TABLE note_images (
    id TEXT PRIMARY KEY NOT NULL,
    -- A data URL.
    data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
