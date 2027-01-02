import { getSetting, inOrder, setSetting } from "./db";

const KEY = "cube.times";

export interface SolveTime {
  ms: number;
  /** When it was solved, as an ISO date. */
  date: string;
}

export interface Session {
  id: string;
  name: string;
  /** Newest first. */
  times: SolveTime[];
}

export interface Sessions {
  /** The id of the one that is open. */
  current: string;
  /** Never empty. */
  all: Session[];
}

export const newSession = (name: string, times: SolveTime[] = []): Session => ({
  id: crypto.randomUUID(),
  name,
  times,
});

/** Reads what was saved. Before there were sessions, it was only a list of times. */
export function readSessions(saved: string | null): Sessions {
  const value: Sessions | SolveTime[] = JSON.parse(saved ?? "[]");
  if (!Array.isArray(value)) return value;
  const first = newSession("Session 1", value);
  return { current: first.id, all: [first] };
}

export const loadSessions = () => inOrder(async () => readSessions(await getSetting(KEY)));

export const saveSessions = (sessions: Sessions) =>
  inOrder(() => setSetting(KEY, JSON.stringify(sessions)));

/** Such as 9.87 or 1:02.05. Cut off instead of rounded, like the timers in competitions. */
export function formatTime(ms: number) {
  const hundredths = Math.floor(ms / 10);
  const minutes = Math.floor(hundredths / 6000);
  const seconds = ((hundredths % 6000) / 100).toFixed(2);
  return minutes ? `${minutes}:${seconds.padStart(5, "0")}` : seconds;
}

/**
 * The average of a number of times up to one of them, without the best and the worst. Null if
 * there are fewer.
 */
export function averageOf(times: SolveTime[], count: number, from = 0) {
  if (times.length < from + count) return null;
  const middle = times
    .slice(from, from + count)
    .map(({ ms }) => ms)
    .sort((a, b) => a - b)
    .slice(1, -1);
  return middle.reduce((sum, ms) => sum + ms, 0) / middle.length;
}

/** The lowest of some times and averages, or null if there are none. */
export function bestOf(values: (number | null)[]) {
  const known = values.filter((value) => value !== null);
  return known.length ? known.reduce((a, b) => Math.min(a, b)) : null;
}
