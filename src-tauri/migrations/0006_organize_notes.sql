CREATE TABLE note_folders (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Deleting a folder keeps its notes.
ALTER TABLE notes ADD COLUMN folder_id TEXT REFERENCES note_folders(id) ON DELETE SET NULL;
ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
