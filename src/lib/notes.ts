import type { JSONContent } from "@tiptap/react";
import { getDb, inOrder } from "./db";

export interface Folder {
  id: string;
  name: string;
}

/** Where a note is in the list. */
export interface Place {
  /** Null for a note that isn't in a folder. */
  folderId: string | null;
  pinned: boolean;
}

export interface NoteSummary extends Place {
  id: string;
  title: string;
  text: string;
  updatedAt: Date;
}

export interface Note extends Place {
  id: string;
  title: string;
  /** Null for a note that has nothing in it yet. */
  content: JSONContent | null;
}

export interface NoteDraft extends Omit<Note, keyof Place> {
  content: JSONContent;
  text: string;
}

export const listNotes = () =>
  inOrder(async (): Promise<NoteSummary[]> => {
    const db = await getDb();
    const rows = await db.select<
      {
        id: string;
        title: string;
        text: string;
        updated_at: string;
        folder_id: string | null;
        pinned: number;
      }[]
    >("SELECT id, title, text, updated_at, folder_id, pinned FROM notes ORDER BY updated_at DESC");
    // SQLite's CURRENT_TIMESTAMP is UTC, as "YYYY-MM-DD HH:MM:SS".
    return rows.map(({ id, title, text, updated_at, folder_id, pinned }) => ({
      id,
      title,
      text,
      folderId: folder_id,
      pinned: !!pinned,
      updatedAt: new Date(`${updated_at.replace(" ", "T")}Z`),
    }));
  });

export const getNote = (id: string) =>
  inOrder(async (): Promise<Note> => {
    const db = await getDb();
    const [row] = await db.select<
      { title: string; content: string; folder_id: string | null; pinned: number }[]
    >("SELECT title, content, folder_id, pinned FROM notes WHERE id = $1", [id]);
    if (!row) throw new Error("This note no longer exists");
    return {
      id,
      title: row.title,
      content: JSON.parse(row.content),
      folderId: row.folder_id,
      pinned: !!row.pinned,
    };
  });

/** `place` is only for a note that hasn't been saved before. */
export const saveNote = ({ id, title, content, text }: NoteDraft, place: Place) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute(
      `INSERT INTO notes (id, title, content, text, folder_id, pinned)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT(id) DO UPDATE
       SET title = excluded.title, content = excluded.content, text = excluded.text,
           updated_at = CURRENT_TIMESTAMP`,
      [id, title, JSON.stringify(content), text, place.folderId, Number(place.pinned)],
    );
  });

/** Doesn't count as a change to the note, so its date stays. */
export const placeNote = (id: string, { folderId, pinned }: Place) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute("UPDATE notes SET folder_id = $1, pinned = $2 WHERE id = $3", [
      folderId,
      Number(pinned),
      id,
    ]);
  });

export const deleteNote = (id: string) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute("DELETE FROM notes WHERE id = $1", [id]);
  });

export const sortFolders = (folders: Folder[]) =>
  [...folders].sort((a, b) => a.name.localeCompare(b.name));

export const listFolders = () =>
  inOrder(async () => {
    const db = await getDb();
    return sortFolders(await db.select<Folder[]>("SELECT id, name FROM note_folders"));
  });

/** Adds a folder, or renames the one with this id. */
export const saveFolder = ({ id, name }: Folder) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute(
      `INSERT INTO note_folders (id, name) VALUES ($1, $2)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name`,
      [id, name],
    );
  });

/** Its notes stay, without a folder. */
export const deleteFolder = (id: string) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute("DELETE FROM note_folders WHERE id = $1", [id]);
  });
