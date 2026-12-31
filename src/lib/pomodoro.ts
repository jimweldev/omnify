import { useEffect, useState } from "react";

export type Phase = "work" | "break";

export const PHASE_LABEL: Record<Phase, string> = { work: "Work", break: "Break" };

/** One hour of the schedule, in minutes past the hour. Keep in sync with src-tauri/src/pomodoro.rs. */
export const SEGMENTS: { phase: Phase; start: number; end: number }[] = [
  { phase: "work", start: 0, end: 25 },
  { phase: "break", start: 25, end: 30 },
  { phase: "work", start: 30, end: 55 },
  { phase: "break", start: 55, end: 60 },
];

export function pomodoroAt(now: Date) {
  const seconds = now.getMinutes() * 60 + now.getSeconds();
  const index = SEGMENTS.findIndex((segment) => seconds < segment.end * 60);
  const secondsLeft = SEGMENTS[index].end * 60 - seconds;
  return {
    index,
    phase: SEGMENTS[index].phase,
    minute: seconds / 60,
    timeLeft: `${pad(Math.floor(secondsLeft / 60))}:${pad(secondsLeft % 60)}`,
  };
}

/** The phases after the current one, with their start times. */
export function upcoming(now: Date, count: number) {
  const { index } = pomodoroAt(now);
  return Array.from({ length: count }, (_, i) => {
    const next = index + 1 + i;
    const segment = SEGMENTS[next % SEGMENTS.length];
    const startsAt = new Date(now);
    startsAt.setMinutes(Math.floor(next / SEGMENTS.length) * 60 + segment.start, 0, 0);
    return { phase: segment.phase, startsAt, minutes: segment.end - segment.start };
  });
}

/** The current time, updated once a second. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const schedule = () => {
      // Aim just past the next full second, so the countdown never skips one.
      timer = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, 1010 - (Date.now() % 1000));
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);
  return now;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}
