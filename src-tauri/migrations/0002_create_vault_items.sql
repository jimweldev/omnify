-- Every credential field, including its name, is inside the encrypted `data`.
CREATE TABLE vault_items (
    id TEXT PRIMARY KEY NOT NULL,
    nonce BLOB NOT NULL,
    data BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
