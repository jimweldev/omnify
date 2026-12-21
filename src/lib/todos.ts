import { getDb } from "@/lib/db"
import { todayKey } from "@/lib/tasks"

export const STATUSES = ["todo", "in_progress", "done"] as const
export type TodoStatus = (typeof STATUSES)[number]

export const STATUS_LABELS: Record<TodoStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
}

/** Todo ids per column, top to bottom. */
export type Board = Record<TodoStatus, number[]>

export function isStatus(value: unknown): value is TodoStatus {
  return STATUSES.includes(value as TodoStatus)
}

export interface Todo {
  id: number
  title: string
  status: TodoStatus
  /** Same as `status === "done"`. */
  done: boolean
  /** Local date (YYYY-MM-DD), or null for no due date. */
  dueOn: string | null
  position: number
}

interface TodoRow {
  id: number
  title: string
  status: string
  done: number
  due_on: string | null
  position: number
}

function fromRow(row: TodoRow): Todo {
  return {
    id: row.id,
    title: row.title,
    status: isStatus(row.status) ? row.status : "todo",
    done: row.status === "done",
    dueOn: row.due_on,
    position: row.position,
  }
}

export async function listTodos(): Promise<Todo[]> {
  const db = await getDb()
  const rows = await db.select<TodoRow[]>(
    "SELECT id, title, status, done, due_on, position FROM todos ORDER BY position, id",
  )
  return rows.map(fromRow)
}

/** Adds to the top of the To do column. */
export async function createTodo(title: string, dueOn: string | null): Promise<Todo> {
  const db = await getDb()
  const [{ position }] = await db.select<{ position: number }[]>(
    "SELECT COALESCE(MIN(position) - 1, 0) AS position FROM todos",
  )
  const result = await db.execute(
    "INSERT INTO todos (title, due_on, position, created_at) VALUES ($1, $2, $3, $4)",
    [title, dueOn, position, Date.now()],
  )
  return {
    id: Number(result.lastInsertId),
    title,
    status: "todo",
    done: false,
    dueOn,
    position,
  }
}

export async function updateTodo(
  id: number,
  input: Pick<Todo, "title" | "dueOn">,
): Promise<void> {
  const db = await getDb()
  await db.execute("UPDATE todos SET title = $1, due_on = $2 WHERE id = $3", [
    input.title,
    input.dueOn,
    id,
  ])
}

/** Move a todo to another column (its position is left as is). */
export async function setTodoStatus(id: number, status: TodoStatus): Promise<void> {
  const db = await getDb()
  await db.execute(
    `UPDATE todos SET status = $1, done = $2,
       completed_at = CASE WHEN $2 = 1 THEN COALESCE(completed_at, $3) ELSE NULL END
     WHERE id = $4`,
    [status, status === "done" ? 1 : 0, Date.now(), id],
  )
}

export async function deleteTodo(id: number): Promise<void> {
  const db = await getDb()
  await db.execute("DELETE FROM todos WHERE id = $1", [id])
}

export async function deleteDoneTodos(): Promise<void> {
  const db = await getDb()
  await db.execute("DELETE FROM todos WHERE status = 'done'")
}

/** Save the whole board after a drag: each todo's column and place in it. */
export async function saveBoard(board: Board, previous: Todo[]): Promise<void> {
  const db = await getDb()
  const before = new Map(previous.map((t) => [t.id, t]))
  for (const status of STATUSES) {
    for (const [index, id] of board[status].entries()) {
      const old = before.get(id)
      if (old && old.status === status && old.position === index) continue
      if (!old || old.status !== status) await setTodoStatus(id, status)
      await db.execute("UPDATE todos SET position = $1 WHERE id = $2", [index, id])
    }
  }
}

// ---- Due dates ----------------------------------------------------------

export function dateToKey(date: Date): string {
  return todayKey(date)
}

export function keyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number)
  return new Date(y, m - 1, d)
}

export type DueState = "overdue" | "today" | "upcoming"

export function dueState(dueOn: string, today = todayKey()): DueState {
  if (dueOn < today) return "overdue"
  if (dueOn === today) return "today"
  return "upcoming"
}

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" })
const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })

/** "Today", "Tomorrow", "Yesterday", "Fri", "Mar 4". */
export function formatDue(dueOn: string, now = new Date()): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const date = keyToDate(dueOn)
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000)
  if (days === 0) return "Today"
  if (days === 1) return "Tomorrow"
  if (days === -1) return "Yesterday"
  if (days > 1 && days < 7) return dayFormat.format(date)
  return dateFormat.format(date)
}
