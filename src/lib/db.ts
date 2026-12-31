import Database from "@tauri-apps/plugin-sql";

/** Must match `plugins.sql.preload` in tauri.conf.json and `DB_URL` in src-tauri/src/db.rs. */
const DB_URL = "sqlite:omnify.db";

let connection: Promise<Database> | null = null;

export function getDb(): Promise<Database> {
  connection ??= Database.load(DB_URL).catch((error) => {
    connection = null; // let the next call retry
    throw error;
  });
  return connection;
}

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<{ value: string }[]>(
    "SELECT value FROM settings WHERE key = $1",
    [key],
  );
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    [key, value],
  );
}

let last: Promise<unknown> = Promise.resolve();

/** Runs one at a time, so an older save can't land after a newer save, a read or a delete. */
export function inOrder<T>(action: () => Promise<T>): Promise<T> {
  const next = last.then(action, action);
  last = next.catch(() => {});
  return next;
}
