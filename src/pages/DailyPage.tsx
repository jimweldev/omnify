import { useCallback, useEffect, useState } from "react";
import { AlarmClock, Check, Pencil, Play, Plus } from "lucide-react";
import { iconButtonClass, primaryButtonClass } from "../components/buttons";
import DailyDialog from "../components/DailyDialog";
import ReplyView from "../components/ReplyView";
import Switch from "../components/Switch";
import {
  describeDays,
  formatTime,
  listDaily,
  onDailyChanged,
  runDailyNow,
  setDailyDone,
  setDailyEnabled,
  type DailyTask,
  type Reply,
} from "../lib/daily";
import { showError } from "../lib/toast";

function describeTask({ days, requests, autoSend }: DailyTask) {
  if (!requests.length) return describeDays(days);
  const count = `${requests.length} API ${requests.length === 1 ? "request" : "requests"}`;
  return `${describeDays(days)}, ${count}${autoSend ? "" : " to send yourself"}`;
}

const STATUS_LABEL = { ok: "Last run", failed: "Failed", missed: "Missed" };

function describeLastRun({ at, status, message }: NonNullable<DailyTask["lastRun"]>) {
  const when = new Date(at * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return `${STATUS_LABEL[status]} ${when}: ${message}`;
}

export default function DailyPage() {
  const [tasks, setTasks] = useState<DailyTask[] | null>(null);
  // Adds a task unless `task` is set.
  const [dialog, setDialog] = useState<{ task: DailyTask | null } | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; replies: Reply[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      listDaily().then(
        (daily) => {
          setTasks(daily);
          setError(null);
        },
        (reason) => setError(`Couldn't load your daily tasks: ${reason}`),
      ),
    [],
  );

  useEffect(() => {
    load();
    const unlisten = onDailyChanged(load);
    return () => {
      unlisten.then((stop) => stop(), console.error);
    };
  }, [load]);

  async function attempt(action: () => Promise<void>) {
    try {
      await action();
    } catch (reason) {
      showError(String(reason));
    }
    await load();
  }

  async function run(id: string) {
    setRunning(id);
    setResult(null);
    await attempt(async () => setResult({ id, replies: await runDailyNow(id) }));
    setRunning(null);
  }

  const addButton = (
    <button
      type="button"
      className={`flex items-center gap-2 ${primaryButtonClass}`}
      onClick={() => setDialog({ task: null })}
    >
      <Plus size={16} aria-hidden="true" />
      Add daily task
    </button>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">Daily tasks</h1>
        {!!tasks?.length && addButton}
      </div>
      {!!tasks?.length && (
        <p className="mt-2 text-sm text-muted">
          They run while Omnify is open or in the tray, and the PC is awake.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-work-text select-text">
          {error}
        </p>
      )}

      {tasks?.length === 0 && (
        <div className="mt-20 flex flex-col items-center text-center">
          <AlarmClock size={36} strokeWidth={1.5} className="text-muted" aria-hidden="true" />
          <h2 className="mt-4 font-display text-lg font-semibold">No daily tasks yet</h2>
          <p className="mt-1 mb-5 max-w-sm text-sm text-muted">
            Omnify reminds you at a set time, and can send API requests too. It works while Omnify is
            open or in the tray, and the PC is awake.
          </p>
          {addButton}
        </div>
      )}

      {!!tasks?.length && (
        <ul className="mt-5 divide-y divide-line rounded-xl border border-line px-5">
          {tasks.map((task) => (
            <li key={task.id} className="py-3">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={task.doneToday}
                  aria-label={`${task.name} done today`}
                  title={task.doneToday ? "Done today" : "Mark as done today"}
                  onClick={() => attempt(() => setDailyDone(task.id, !task.doneToday))}
                  className={`grid size-5 shrink-0 place-items-center rounded-md border ${
                    task.doneToday
                      ? "border-ink bg-ink text-surface"
                      : "border-line-strong hover:bg-hover"
                  }`}
                >
                  {task.doneToday && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                </button>
                <div className={`min-w-0 flex-1 ${task.enabled ? "" : "opacity-60"}`}>
                  <p className="flex items-baseline gap-2">
                    <span className="shrink-0 font-display text-lg font-semibold tabular-nums">
                      {formatTime(task.time)}
                    </span>
                    <span
                      className={`truncate font-medium ${
                        task.doneToday ? "text-muted line-through" : ""
                      }`}
                    >
                      {task.name}
                    </span>
                  </p>
                  <p className="text-sm text-muted">{describeTask(task)}</p>
                  {task.lastRun && (
                    <p
                      className={`text-sm select-text ${
                        task.lastRun.status === "ok" ? "text-muted" : "text-work-text"
                      }`}
                    >
                      {describeLastRun(task.lastRun)}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Run ${task.name} now`}
                    title={task.requests.length && !task.autoSend ? "Send requests" : "Run now"}
                    disabled={running !== null}
                    className={`${iconButtonClass} disabled:opacity-40`}
                    onClick={() => run(task.id)}
                  >
                    <Play size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${task.name}`}
                    title="Edit"
                    className={iconButtonClass}
                    onClick={() => setDialog({ task })}
                  >
                    <Pencil size={17} />
                  </button>
                </div>
                <Switch
                  label={`${task.name} on`}
                  checked={task.enabled}
                  onChange={(enabled) => attempt(() => setDailyEnabled(task.id, enabled))}
                />
              </div>
              {result?.id === task.id &&
                result.replies.map((reply, index) => (
                  <ReplyView key={index} number={index + 1} reply={reply} />
                ))}
            </li>
          ))}
        </ul>
      )}

      {dialog && (
        <DailyDialog
          task={dialog.task}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setResult(null);
            load();
          }}
        />
      )}
    </div>
  );
}
