import { invoke } from "@tauri-apps/api/core"

import { getDb } from "@/lib/db"

/** Emitted by Rust when a task's alarm goes off. Payload: {@link AlarmEvent}. */
export const ALARM_EVENT = "tasks://alarm"

/** Days of the week as bits: bit 0 = Sunday ... bit 6 = Saturday. */
export const EVERY_DAY = 0b1111111
export const WEEKDAYS = 0b0111110
export const WEEKENDS = 0b1000001
/** No repeat: rings once at the next matching time, then switches off. */
export const ONCE = 0

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
export const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"]

export interface Task {
  id: number
  title: string
  /** Minutes after midnight, 0–1439. */
  minute: number
  /** Repeat days bitmask; {@link ONCE} for no repeat. */
  days: number
  enabled: boolean
  /** Local date (YYYY-MM-DD) the task was last marked done. */
  doneOn: string | null
}

export interface AlarmEvent {
  id: number
  title: string
  minute: number
  /** True when this is a snoozed alarm ringing again. */
  snoozed: boolean
}

interface TaskRow {
  id: number
  title: string
  minute: number
  days: number
  enabled: number
  done_on: string | null
}

function fromRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    minute: row.minute,
    days: row.days,
    enabled: row.enabled === 1,
    doneOn: row.done_on,
  }
}

/** Today's local date as YYYY-MM-DD (the format stored in `done_on`). */
export function todayKey(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function isDoneToday(task: Task, now = new Date()): boolean {
  return task.doneOn === todayKey(now)
}

/** Whether the task is on today's list: it repeats today, or it is a one-off. */
export function isScheduledToday(task: Task, now = new Date()): boolean {
  return task.days === ONCE || (task.days & (1 << now.getDay())) !== 0
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => a.minute - b.minute || a.id - b.id)
}

export async function listTasks(): Promise<Task[]> {
  const db = await getDb()
  const rows = await db.select<TaskRow[]>(
    "SELECT id, title, minute, days, enabled, done_on FROM tasks ORDER BY minute, id",
  )
  return rows.map(fromRow)
}

export async function createTask(
  input: Pick<Task, "title" | "minute" | "days">,
): Promise<Task> {
  const db = await getDb()
  const result = await db.execute(
    "INSERT INTO tasks (title, minute, days, enabled, created_at) VALUES ($1, $2, $3, 1, $4)",
    [input.title, input.minute, input.days, Date.now()],
  )
  return {
    id: Number(result.lastInsertId),
    ...input,
    enabled: true,
    doneOn: null,
  }
}

export async function updateTask(
  id: number,
  input: Pick<Task, "title" | "minute" | "days" | "enabled">,
): Promise<void> {
  const db = await getDb()
  await db.execute(
    "UPDATE tasks SET title = $1, minute = $2, days = $3, enabled = $4 WHERE id = $5",
    [input.title, input.minute, input.days, input.enabled ? 1 : 0, id],
  )
}

export async function setTaskEnabled(id: number, enabled: boolean): Promise<void> {
  const db = await getDb()
  await db.execute("UPDATE tasks SET enabled = $1 WHERE id = $2", [enabled ? 1 : 0, id])
}

export async function setTaskDone(id: number, doneOn: string | null): Promise<void> {
  const db = await getDb()
  await db.execute("UPDATE tasks SET done_on = $1 WHERE id = $2", [doneOn, id])
}

export async function deleteTask(id: number): Promise<void> {
  const db = await getDb()
  await db.execute("DELETE FROM tasks WHERE id = $1", [id])
}

/**
 * Hand the alarm list to the Rust scheduler, which rings them on time even
 * while the window is hidden. Call after every change.
 */
export async function syncAlarms(tasks: Task[]): Promise<void> {
  await invoke("set_alarms", {
    alarms: tasks.map((task) => ({
      id: task.id,
      title: task.title,
      minute: task.minute,
      days: task.days,
      enabled: task.enabled,
      doneOn: task.doneOn,
    })),
  })
}

/** Ring this alarm again in `minutes`. */
export async function snoozeAlarm(task: Pick<Task, "id" | "title" | "minute">, minutes: number) {
  await invoke("snooze_alarm", {
    id: task.id,
    title: task.title,
    minute: task.minute,
    minutes,
  })
}

// ---- Formatting ---------------------------------------------------------

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })

export function formatMinute(minute: number): string {
  const date = new Date(2000, 0, 1, Math.floor(minute / 60), minute % 60)
  return timeFormat.format(date)
}

/** "HH:MM" for an `<input type="time">`. */
export function minuteToInput(minute: number): string {
  const h = String(Math.floor(minute / 60)).padStart(2, "0")
  const m = String(minute % 60).padStart(2, "0")
  return `${h}:${m}`
}

export function inputToMinute(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(value)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h > 23 || m > 59) return null
  return h * 60 + m
}

/** "Every day", "Weekdays", "Mon, Wed, Fri", "Once"... like a phone alarm. */
export function formatDays(days: number): string {
  if (days === ONCE) return "Once"
  if (days === EVERY_DAY) return "Every day"
  if (days === WEEKDAYS) return "Weekdays"
  if (days === WEEKENDS) return "Weekends"
  // Monday first, like most calendars.
  return [1, 2, 3, 4, 5, 6, 0]
    .filter((day) => days & (1 << day))
    .map((day) => DAY_LABELS[day])
    .join(", ")
}

/** When the alarm next rings, or null if it is off. */
export function nextRing(task: Task, now = new Date()): Date | null {
  if (!task.enabled) return null
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, task.minute)
    if (at <= now) continue
    // Done today means today's ring is skipped.
    if (offset === 0 && isDoneToday(task, now)) continue
    if (task.days === ONCE || task.days & (1 << day.getDay())) return at
  }
  return null
}

/** "Rings in 5 hr 12 min", like the toast a phone shows when you set an alarm. */
export function formatRingsIn(at: Date, now = new Date()): string {
  const total = Math.max(1, Math.ceil((at.getTime() - now.getTime()) / 60_000))
  const days = Math.floor(total / 1440)
  const hours = Math.floor((total % 1440) / 60)
  const minutes = total % 60
  const parts: string[] = []
  if (days) parts.push(`${days} day${days === 1 ? "" : "s"}`)
  if (hours) parts.push(`${hours} hr`)
  if (minutes && !days) parts.push(`${minutes} min`)
  return `Rings in ${parts.join(" ") || "less than a minute"}`
}
