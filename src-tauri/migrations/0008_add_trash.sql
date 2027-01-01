-- When it was moved to the trash, or NULL. Deleted for good after 30 days, see src/lib/trash.ts.
ALTER TABLE notes ADD COLUMN deleted_at TEXT;
ALTER TABLE todos ADD COLUMN deleted_at TEXT;
ALTER TABLE daily_tasks ADD COLUMN deleted_at TEXT;
