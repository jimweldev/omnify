import Database from "@tauri-apps/plugin-sql"

/** Must match `DB_URL` in src-tauri/src/db.rs, where the migrations live. */
const DB_URL = "sqlite:omnify.db"

let db: Promise<Database> | null = null

/** The app's SQLite database, opened (and migrated) once on first use. */
export function getDb(): Promise<Database> {
  db ??= Database.load(DB_URL).catch((error) => {
    db = null // let the next call retry
    throw error
  })
  return db
}
