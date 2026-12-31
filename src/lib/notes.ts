import type { JSONContent } from "@tiptap/react";
import { getDb, inOrder } from "./db";

export interface NoteSummary {
  id: string;
  title: string;
  text: string;
  updatedAt: Date;
}

export interface Note {
  id: string;
  title: string;
  /** Null for a note that has nothing in it yet. */
  content: JSONContent | null;
}

export interface NoteDraft extends Note {
  content: JSONContent;
  text: string;
}

export const listNotes = () =>
  inOrder(async (): Promise<NoteSummary[]> => {
    const db = await getDb();
    const rows = await db.select<
      { id: string; title: string; text: string; updated_at: string }[]
    >("SELECT id, title, text, updated_at FROM notes ORDER BY updated_at DESC");
    // SQLite's CURRENT_TIMESTAMP is UTC, as "YYYY-MM-DD HH:MM:SS".
    return rows.map(({ updated_at, ...row }) => ({
      ...row,
      updatedAt: new Date(`${updated_at.replace(" ", "T")}Z`),
    }));
  });

export const getNote = (id: string) =>
  inOrder(async (): Promise<Note> => {
    const db = await getDb();
    const [row] = await db.select<{ title: string; content: string }[]>(
      "SELECT title, content FROM notes WHERE id = $1",
      [id],
    );
    if (!row) throw new Error("This note no longer exists");
    return { id, title: row.title, content: JSON.parse(row.content) };
  });

export const saveNote = ({ id, title, content, text }: NoteDraft) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute(
      `INSERT INTO notes (id, title, content, text) VALUES ($1, $2, $3, $4)
       ON CONFLICT(id) DO UPDATE
       SET title = excluded.title, content = excluded.content, text = excluded.text,
           updated_at = CURRENT_TIMESTAMP`,
      [id, title, JSON.stringify(content), text],
    );
  });

export const deleteNote = (id: string) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute("DELETE FROM notes WHERE id = $1", [id]);
  });
