/**
 * Fixed, clock-aligned Pomodoro schedule (local time):
 *   x:00–x:25 focus, x:25–x:30 break, x:30–x:55 focus, x:55–x:00 break.
 *
 * Keep in sync with src-tauri/src/pomodoro.rs, which fires the phase-change
 * event (and chime) even while the window is hidden in the tray.
 */

export type Phase = "focus" | "break"

export interface Segment {
  phase: Phase
  /** Minute of the hour the segment starts at (inclusive). */
  start: number
  /** Minute of the hour the segment ends at (exclusive). */
  end: number
}

export const SEGMENTS: readonly Segment[] = [
  { phase: "focus", start: 0, end: 25 },
  { phase: "break", start: 25, end: 30 },
  { phase: "focus", start: 30, end: 55 },
  { phase: "break", start: 55, end: 60 },
]

export const PHASE_CHANGED_EVENT = "pomodoro://phase-changed"

export interface PomodoroState {
  phase: Phase
  segment: Segment
  /** Seconds until the current phase ends. */
  secondsLeft: number
  /** 0–100 progress through the current phase. */
  progress: number
  /** 0–100 position within the hour, for the timeline marker. */
  hourProgress: number
  /** When the current phase ends (and the next begins). */
  endsAt: Date
}

export function getPomodoroState(now: Date = new Date()): PomodoroState {
  const minute = now.getMinutes()
  const secondOfHour = minute * 60 + now.getSeconds()
  const segment = SEGMENTS.find((s) => minute >= s.start && minute < s.end)!

  const total = (segment.end - segment.start) * 60
  const elapsed = secondOfHour - segment.start * 60
  const secondsLeft = total - elapsed

  const endsAt = new Date(now)
  endsAt.setMinutes(0, 0, 0)
  endsAt.setMinutes(segment.end)

  return {
    phase: segment.phase,
    segment,
    secondsLeft,
    progress: (elapsed / total) * 100,
    hourProgress: ((secondOfHour + now.getMilliseconds() / 1000) / 3600) * 100,
    endsAt,
  }
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}
