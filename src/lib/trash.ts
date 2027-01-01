import { invoke } from "@tauri-apps/api/core";
import { getDb, inOrder } from "./db";

/** How long something stays in the trash. */
export const KEPT_DAYS = 30;

const TABLES = { note: "notes", todo: "todos", daily: "daily_tasks", person: "family_people" } as const;
export type TrashKind = keyof typeof TABLES;

export interface TrashRef {
  kind: TrashKind;
  id: string;
}

export interface TrashItem extends TrashRef {
  title: string;
  deletedAt: Date;
}

/** Days until it is deleted for good. */
export const daysLeft = (deletedAt: Date, now = Date.now()) =>
  Math.max(0, Math.ceil(KEPT_DAYS - (now - deletedAt.getTime()) / (24 * 60 * 60 * 1000)));

/** Deletes what has been in the trash long enough. */
export const clearOldTrash = () =>
  inOrder(async () => {
    const db = await getDb();
    for (const table of Object.values(TABLES)) {
      await db.execute(`DELETE FROM ${table} WHERE deleted_at < datetime('now', $1)`, [
        `-${KEPT_DAYS} days`,
      ]);
    }
  });

/** SQLite's times are UTC, as "YYYY-MM-DD HH:MM:SS". */
const toDate = (time: string) => new Date(`${time.replace(" ", "T")}Z`);

/** Newest first. */
export const listTrash = () =>
  inOrder(async (): Promise<TrashItem[]> => {
    const db = await getDb();
    // Names are encrypted, so only Rust can read them.
    const people = await invoke<{ id: string; title: string; deletedAt: string }[]>("family_trash");
    const rows = await db.select<(TrashRef & { title: string; deleted_at: string })[]>(
      `SELECT 'note' AS kind, id,
              COALESCE(NULLIF(TRIM(title), ''), NULLIF(TRIM(substr(text, 1, 100)), ''),
                       'Untitled note') AS title,
              deleted_at
       FROM notes WHERE deleted_at IS NOT NULL
       UNION ALL
       SELECT 'todo', id, title, deleted_at FROM todos WHERE deleted_at IS NOT NULL
       UNION ALL
       SELECT 'daily', id, name, deleted_at FROM daily_tasks WHERE deleted_at IS NOT NULL`,
    );
    return [
      ...rows.map(({ kind, id, title, deleted_at }) => ({
        kind,
        id,
        title,
        deletedAt: toDate(deleted_at),
      })),
      ...people.map(({ id, title, deletedAt }) => ({
        kind: "person" as const,
        id,
        title,
        deletedAt: toDate(deletedAt),
      })),
    ].sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime());
  });

/**
 * Not for daily tasks. Those are moved in Rust, which also runs them.
 * Resolves to false if it was never saved, so there is nothing to restore.
 */
export const moveToTrash = (kind: Exclude<TrashKind, "daily">, id: string) =>
  inOrder(async () => {
    const db = await getDb();
    const { rowsAffected } = await db.execute(
      `UPDATE ${TABLES[kind]} SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [id],
    );
    return rowsAffected > 0;
  });

const RESTORED_EVENT = "trash-restored";

export async function restore({ kind, id }: TrashRef) {
  if (kind === "daily") {
    await invoke<void>("daily_restore", { id });
  } else {
    await inOrder(async () => {
      const db = await getDb();
      await db.execute(`UPDATE ${TABLES[kind]} SET deleted_at = NULL WHERE id = $1`, [id]);
    });
  }
  window.dispatchEvent(new CustomEvent<TrashRef>(RESTORED_EVENT, { detail: { kind, id } }));
}

/** Called when something was taken out of the trash. Returns how to stop that. */
export function onRestored(handler: (restored: TrashRef) => void) {
  const listener = (event: Event) => handler((event as CustomEvent<TrashRef>).detail);
  window.addEventListener(RESTORED_EVENT, listener);
  return () => window.removeEventListener(RESTORED_EVENT, listener);
}

/** Only deletes what is in the trash, so something just restored is safe. */
export const deleteForever = (items: TrashRef[]) =>
  inOrder(async () => {
    const db = await getDb();
    for (const { kind, id } of items) {
      await db.execute(`DELETE FROM ${TABLES[kind]} WHERE id = $1 AND deleted_at IS NOT NULL`, [id]);
    }
  });
