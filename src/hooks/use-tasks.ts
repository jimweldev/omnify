import { useCallback, useEffect, useRef, useState } from "react"
import { listen } from "@tauri-apps/api/event"

import { playChime, type ChimeSoundId } from "@/lib/chime"
import {
  ALARM_EVENT,
  createTask,
  deleteTask,
  listTasks,
  ONCE,
  setTaskDone,
  setTaskEnabled,
  snoozeAlarm,
  sortTasks,
  syncAlarms,
  todayKey,
  updateTask,
  type AlarmEvent,
  type Task,
} from "@/lib/tasks"

export type TaskInput = Pick<Task, "title" | "minute" | "days">

export interface TasksApi {
  tasks: Task[]
  loading: boolean
  error: string | null
  /** Changes at midnight so "done today" and "today" lists refresh. */
  today: string
  create: (input: TaskInput) => Promise<Task | null>
  update: (id: number, input: TaskInput & { enabled: boolean }) => Promise<void>
  setEnabled: (id: number, enabled: boolean) => Promise<void>
  setDone: (id: number, done: boolean) => Promise<void>
  remove: (id: number) => Promise<void>
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * The daily task list. Use once, at the app root: it also keeps the Rust
 * alarm scheduler in step with the list, so alarms ring without the Tasks
 * tab ever being opened.
 */
export function useTasks(): TasksApi {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [today, setToday] = useState(todayKey)
  const loaded = useRef(false)

  useEffect(() => {
    listTasks()
      .then((rows) => {
        loaded.current = true
        setTasks(rows)
      })
      .catch((e) => setError(message(e)))
      .finally(() => setLoading(false))
  }, [])

  // Every change goes to the scheduler (only once the real list is loaded,
  // so startup never clears the alarms with an empty list).
  useEffect(() => {
    if (!loaded.current) return
    syncAlarms(tasks).catch((e) => console.error("Could not sync alarms", e))
  }, [tasks])

  useEffect(() => {
    const id = window.setInterval(() => setToday(todayKey()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const run = useCallback(async (work: () => Promise<void>) => {
    try {
      await work()
      setError(null)
    } catch (e) {
      setError(message(e))
      listTasks().then(setTasks).catch(() => {})
    }
  }, [])

  const create = useCallback(async (input: TaskInput) => {
    try {
      const task = await createTask(input)
      setTasks((prev) => sortTasks([...prev, task]))
      setError(null)
      return task
    } catch (e) {
      setError(message(e))
      return null
    }
  }, [])

  const update = useCallback(
    (id: number, input: TaskInput & { enabled: boolean }) =>
      run(async () => {
        setTasks((prev) =>
          sortTasks(prev.map((t) => (t.id === id ? { ...t, ...input } : t))),
        )
        await updateTask(id, input)
      }),
    [run],
  )

  const setEnabled = useCallback(
    (id: number, enabled: boolean) =>
      run(async () => {
        setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, enabled } : t)))
        await setTaskEnabled(id, enabled)
      }),
    [run],
  )

  const setDone = useCallback(
    (id: number, done: boolean) =>
      run(async () => {
        const doneOn = done ? todayKey() : null
        setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, doneOn } : t)))
        await setTaskDone(id, doneOn)
      }),
    [run],
  )

  const remove = useCallback(
    (id: number) =>
      run(async () => {
        setTasks((prev) => prev.filter((t) => t.id !== id))
        await deleteTask(id)
      }),
    [run],
  )

  return { tasks, loading, error, today, create, update, setEnabled, setDone, remove }
}

const SNOOZE_MINUTES = 10
/** Seconds between chimes while an alarm rings. */
const RING_EVERY = 3
/** Stop the sound after this long; the alarm stays on screen. */
const RING_FOR = 60

export interface RingingAlarms {
  /** Alarms waiting to be answered, oldest first. */
  ringing: AlarmEvent[]
  snoozeMinutes: number
  dismiss: (alarm: AlarmEvent) => void
  snooze: (alarm: AlarmEvent) => void
  markDone: (alarm: AlarmEvent) => void
}

/**
 * Listens for alarms from Rust and rings (repeats the chime) until each one
 * is dismissed, snoozed or marked done, like a phone alarm.
 */
export function useTaskAlarms(
  api: Pick<TasksApi, "tasks" | "setEnabled" | "setDone">,
  chime: { volume: number; sound: ChimeSoundId },
): RingingAlarms {
  const [ringing, setRinging] = useState<AlarmEvent[]>([])
  const apiRef = useRef(api)
  apiRef.current = api
  const chimeRef = useRef(chime)
  chimeRef.current = chime

  useEffect(() => {
    const unlisten = listen<AlarmEvent>(ALARM_EVENT, ({ payload }) => {
      setRinging((prev) => [...prev.filter((a) => a.id !== payload.id), payload])
      // A one-off alarm switches itself off once it has rung.
      const task = apiRef.current.tasks.find((t) => t.id === payload.id)
      if (task && task.days === ONCE && !payload.snoozed) {
        void apiRef.current.setEnabled(task.id, false)
      }
    })
    return () => {
      void unlisten.then((fn) => fn())
    }
  }, [])

  const isRinging = ringing.length > 0
  const latest = ringing.at(-1)
  useEffect(() => {
    if (!isRinging) return
    const started = Date.now()
    const ringOnce = () => playChime(chimeRef.current.volume || 60, chimeRef.current.sound)
    ringOnce()
    const id = window.setInterval(() => {
      if (Date.now() - started > RING_FOR * 1000) {
        window.clearInterval(id)
        return
      }
      ringOnce()
    }, RING_EVERY * 1000)
    return () => window.clearInterval(id)
    // Restart the ring when a new alarm arrives.
  }, [isRinging, latest])

  const close = useCallback((alarm: AlarmEvent) => {
    setRinging((prev) => prev.filter((a) => a.id !== alarm.id))
  }, [])

  const snooze = useCallback(
    (alarm: AlarmEvent) => {
      close(alarm)
      snoozeAlarm(alarm, SNOOZE_MINUTES).catch((e) => console.error("Could not snooze", e))
    },
    [close],
  )

  const markDone = useCallback(
    (alarm: AlarmEvent) => {
      close(alarm)
      void apiRef.current.setDone(alarm.id, true)
    },
    [close],
  )

  return { ringing, snoozeMinutes: SNOOZE_MINUTES, dismiss: close, snooze, markDone }
}
