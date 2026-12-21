import { getDb } from "@/lib/db"

export interface Section {
  id: number
  name: string
  noteCount: number
}

interface SectionRow {
  id: number
  name: string
  note_count: number
}

/** All sections in the user's order, with how many notes each holds. */
export async function listSections(): Promise<Section[]> {
  const db = await getDb()
  const rows = await db.select<SectionRow[]>(
    `SELECT s.id, s.name, COUNT(n.id) AS note_count
       FROM sections s
       LEFT JOIN notes n ON n.section_id = s.id
      GROUP BY s.id
      ORDER BY s.position, s.id`,
  )
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    noteCount: row.note_count,
  }))
}

/** How many notes are in no section. */
export async function countUnsectioned(): Promise<number> {
  const db = await getDb()
  const [row] = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) AS count FROM notes WHERE section_id IS NULL",
  )
  return row?.count ?? 0
}

/** Adds a section at the end of the list. */
export async function createSection(name: string): Promise<number> {
  const db = await getDb()
  const result = await db.execute(
    `INSERT INTO sections (name, created_at, position)
     VALUES ($1, $2, (SELECT COALESCE(MAX(position) + 1, 0) FROM sections))`,
    [name.trim(), Date.now()],
  )
  return result.lastInsertId!
}

export async function renameSection(id: number, name: string): Promise<void> {
  const db = await getDb()
  await db.execute("UPDATE sections SET name = $1 WHERE id = $2", [
    name.trim(),
    id,
  ])
}

/** Saves a new order: `ids` from first to last. */
export async function reorderSections(ids: number[]): Promise<void> {
  const db = await getDb()
  for (const [position, id] of ids.entries()) {
    await db.execute("UPDATE sections SET position = $1 WHERE id = $2", [
      position,
      id,
    ])
  }
}

/** Deletes the section. Its notes are kept, moved to no section. */
export async function deleteSection(id: number): Promise<void> {
  const db = await getDb()
  // Done explicitly as well as by the foreign key, in case foreign keys are off.
  await db.execute("UPDATE notes SET section_id = NULL WHERE section_id = $1", [
    id,
  ])
  await db.execute("DELETE FROM sections WHERE id = $1", [id])
}
