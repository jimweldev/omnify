import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

/** Can contain vault values and earlier responses. See src-tauri/src/request.rs. */
export interface ApiRequest {
  method: (typeof METHODS)[number];
  url: string;
  /** One "Name: value" per line. */
  headers: string;
  body: string;
  /** A response field that shows whether it really worked. Empty for no check. */
  checkField: string;
  /** What the field must be. Commas separate several accepted values. */
  checkValues: string;
}

export interface DailyDraft {
  name: string;
  /** Local time, HH:MM. */
  time: string;
  /** One bit per weekday. Bit 0 is Monday, bit 6 is Sunday. */
  days: number;
  /** Sent in order. Empty for a plain reminder. */
  requests: ApiRequest[];
  /** Whether the alarm sends the requests. If not, the user does. */
  autoSend: boolean;
  /** Whether requests that missed their time are still sent later the same day. */
  sendLate: boolean;
}

export interface DailyTask extends DailyDraft {
  id: string;
  enabled: boolean;
  /** The id of each vault credential the requests use, by name. */
  vault: Record<string, string>;
  doneToday: boolean;
  lastRun: {
    /** Unix seconds. */
    at: number;
    status: "ok" | "failed" | "missed";
    message: string;
    /** Whether the user is done with this failure. */
    dismissed: boolean;
  } | null;
}

export interface Reply {
  ok: boolean;
  message: string;
  /** The start of the response. */
  body: string;
  /** The values in the response that later requests can use, such as "user.id". */
  fields: string[];
}

export const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const ALL_DAYS = 0b1111111;
const WEEKDAYS = 0b0011111;
const WEEKEND = 0b1100000;

export function describeDays(days: number) {
  if (days === ALL_DAYS) return "Every day";
  if (days === WEEKDAYS) return "Weekdays";
  if (days === WEEKEND) return "Weekends";
  return DAYS.filter((_, index) => days & (1 << index))
    .map((day) => day.slice(0, 3))
    .join(", ");
}

/** "09:00" in the user's own time format. */
export function formatTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

const STATUS_LABEL = { ok: "Last run", failed: "Failed", missed: "Missed" };

export function describeLastRun({ at, status, message }: NonNullable<DailyTask["lastRun"]>) {
  const when = new Date(at * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return `${STATUS_LABEL[status]} ${when}: ${message}`;
}

export const listDaily = () => invoke<DailyTask[]>("daily_list");
export const saveDaily = (id: string | null, draft: DailyDraft) =>
  invoke<void>("daily_save", { id, draft });
export const setDailyEnabled = (id: string, enabled: boolean) =>
  invoke<void>("daily_set_enabled", { id, enabled });
export const setDailyDone = (id: string, done: boolean) =>
  invoke<void>("daily_set_done", { id, done });
/** Takes the last failure off the action items. */
export const dismissDaily = (id: string) => invoke<void>("daily_dismiss", { id });
/** Moves it to the trash. */
export const deleteDaily = (id: string) => invoke<void>("daily_delete", { id });
/** Sends the requests, also those that aren't sent automatically. Resolves to how each request went. */
export const runDailyNow = (id: string) => invoke<Reply[]>("daily_run_now", { id });
/** Sends requests that aren't saved yet. `id` is the task being edited. */
export const testRequests = (id: string | null, requests: ApiRequest[]) =>
  invoke<Reply[]>("daily_test", { id, requests });
/** Called when a task has run or was changed, and when a new day starts. */
export const onDailyChanged = (handler: () => void) => listen("daily-changed", handler);
