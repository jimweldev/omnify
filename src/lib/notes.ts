import { getDb } from "@/lib/db"

export interface NoteSummary {
  id: number
  title: string
  /** Start of the plain text, for the list. */
  preview: string
  sectionId: number | null
  /** Pinned notes stay at the top of the list. */
  pinned: boolean
  createdAt: number
  updatedAt: number
}

export interface Note {
  id: number
  title: string
  /** Rich text as HTML. */
  content: string
  sectionId: number | null
  pinned: boolean
  createdAt: number
  updatedAt: number
}

interface NoteRow {
  id: number
  title: string
  content: string
  preview: string
  section_id: number | null
  pinned: number
  created_at: number
  updated_at: number
}

/** Which notes the list shows: all of them, those in no section, or one section. */
export type SectionFilter = "all" | "none" | number

const PREVIEW_LENGTH = 160

/** Newest first. `search` matches the title or the note's text. */
export async function listNotes(
  search = "",
  section: SectionFilter = "all",
): Promise<NoteSummary[]> {
  const db = await getDb()
  const where: string[] = []
  const values: unknown[] = []
  const term = search.trim()
  if (term) {
    values.push(`%${escapeLike(term)}%`)
    where.push(
      `(title LIKE $${values.length} ESCAPE '\\' OR text LIKE $${values.length} ESCAPE '\\')`,
    )
  }
  if (section === "none") {
    where.push("section_id IS NULL")
  } else if (section !== "all") {
    values.push(section)
    where.push(`section_id = $${values.length}`)
  }
  const rows = await db.select<NoteRow[]>(
    `SELECT id, title, substr(text, 1, ${PREVIEW_LENGTH}) AS preview,
            section_id, pinned, created_at, updated_at
       FROM notes
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY pinned DESC, updated_at DESC`,
    values,
  )
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    preview: row.preview,
    sectionId: row.section_id,
    pinned: row.pinned === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

export async function getNote(id: number): Promise<Note | null> {
  const db = await getDb()
  const [row] = await db.select<NoteRow[]>(
    "SELECT id, title, content, section_id, pinned, created_at, updated_at FROM notes WHERE id = $1",
    [id],
  )
  return row
    ? {
        id: row.id,
        title: row.title,
        content: row.content,
        sectionId: row.section_id,
        pinned: row.pinned === 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }
    : null
}

export async function createNote(sectionId: number | null = null): Promise<number> {
  const db = await getDb()
  const now = Date.now()
  const result = await db.execute(
    "INSERT INTO notes (title, content, text, section_id, created_at, updated_at) VALUES ('', '', '', $1, $2, $2)",
    [sectionId, now],
  )
  return result.lastInsertId!
}

export interface NotePatch {
  title?: string
  content?: string
  sectionId?: number | null
}

/** Saves the given fields and bumps `updatedAt`. Returns the new timestamp. */
export async function updateNote(id: number, patch: NotePatch): Promise<number> {
  const db = await getDb()
  const now = Date.now()
  const sets = ["updated_at = $1"]
  const values: unknown[] = [now]
  if (patch.title !== undefined) {
    values.push(patch.title)
    sets.push(`title = $${values.length}`)
  }
  if (patch.content !== undefined) {
    values.push(patch.content)
    sets.push(`content = $${values.length}`)
    values.push(htmlToText(patch.content))
    sets.push(`text = $${values.length}`)
  }
  if (patch.sectionId !== undefined) {
    values.push(patch.sectionId)
    sets.push(`section_id = $${values.length}`)
  }
  values.push(id)
  await db.execute(
    `UPDATE notes SET ${sets.join(", ")} WHERE id = $${values.length}`,
    values,
  )
  return now
}

/** Pins or unpins a note. Doesn't change its "edited" time. */
export async function setNotePinned(id: number, pinned: boolean): Promise<void> {
  const db = await getDb()
  await db.execute("UPDATE notes SET pinned = $1 WHERE id = $2", [
    pinned ? 1 : 0,
    id,
  ])
}

/** Pinned first, then most recently edited. Matches the list query's order. */
export function sortNotes<T extends { pinned: boolean; updatedAt: number }>(
  notes: T[],
): T[] {
  return [...notes].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt,
  )
}

export async function deleteNote(id: number): Promise<void> {
  const db = await getDb()
  await db.execute("DELETE FROM notes WHERE id = $1", [id])
}

/** Plain text from editor HTML, with a space between blocks. */
export function htmlToText(html: string): string {
  const spaced = html.replace(
    /<\/(p|h[1-6]|li|blockquote|pre|tr|td|th)>|<br\s*\/?>/gi,
    "$& ",
  )
  const doc = new DOMParser().parseFromString(spaced, "text/html")
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim()
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}
