-- Everything about a person, also their relatives and medical history, is inside the
-- encrypted `data`.
CREATE TABLE family_people (
    id TEXT PRIMARY KEY NOT NULL,
    nonce BLOB NOT NULL,
    data BLOB NOT NULL,
    -- When it was moved to the trash, or NULL.
    deleted_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
