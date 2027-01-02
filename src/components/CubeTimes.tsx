import { useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import {
  averageOf,
  bestOf,
  formatTime,
  newSession,
  type Session,
  type Sessions,
  type SolveTime,
} from "../lib/cubeTimes";
import { buttonClass, iconButtonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { inputClass } from "./Field";
import SessionDialog from "./SessionDialog";

interface Props {
  sessions: Sessions;
  onChange: (sessions: Sessions) => void;
}

const write = (ms: number | null) => (ms === null ? "–" : formatTime(ms));

export default function CubeTimes({ sessions, onChange }: Props) {
  const [dialog, setDialog] = useState<"new" | "rename" | null>(null);
  /** What to delete, once confirmed. */
  const [deleting, setDeleting] = useState<SolveTime | "session" | null>(null);
  const { current, all } = sessions;
  const session = all.find(({ id }) => id === current) ?? all[0];
  const { times } = session;
  const rows = times.map((time, index) => ({
    time,
    ao5: averageOf(times, 5, index),
    ao12: averageOf(times, 12, index),
  }));
  const stats = [
    { label: "Time", values: times.map(({ ms }) => ms) },
    { label: "ao5", values: rows.map(({ ao5 }) => ao5) },
    { label: "ao12", values: rows.map(({ ao12 }) => ao12) },
  ];

  const change = (next: Session) =>
    onChange({ current, all: all.map((other) => (other.id === next.id ? next : other)) });

  function save(name: string) {
    if (dialog === "rename") change({ ...session, name });
    else {
      const added = newSession(name);
      onChange({ current: added.id, all: [...all, added] });
    }
    setDialog(null);
  }

  function remove() {
    setDeleting(null);
    if (deleting !== "session") {
      change({ ...session, times: times.filter((time) => time !== deleting) });
      return;
    }
    const others = all.filter(({ id }) => id !== session.id);
    // There is always a session to put times in.
    const left = others.length ? others : [newSession("Session 1")];
    onChange({ current: left[left.length - 1].id, all: left });
  }

  return (
    <div className="p-4">
      <div className="flex items-center gap-1">
        <select
          aria-label="Session"
          className={`min-w-0 flex-1 ${inputClass}`}
          value={session.id}
          onChange={(event) => onChange({ current: event.target.value, all })}
        >
          {all.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Rename session"
          data-tooltip="Rename session"
          className={iconButtonClass}
          onClick={() => setDialog("rename")}
        >
          <Pencil size={16} />
        </button>
        <button
          type="button"
          aria-label="New session"
          data-tooltip="New session"
          className={iconButtonClass}
          onClick={() => setDialog("new")}
        >
          <Plus size={18} />
        </button>
        <button
          type="button"
          aria-label="Delete session"
          data-tooltip="Delete session"
          className={iconButtonClass}
          onClick={() => setDeleting("session")}
        >
          <Trash2 size={16} />
        </button>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2">
        {stats.map(({ label, values }) => (
          <div key={label} className="rounded-lg bg-chrome p-2.5">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums">
              {write(values[0] ?? null)}
            </dd>
            <dd className="text-xs text-muted tabular-nums">Best {write(bestOf(values))}</dd>
          </div>
        ))}
      </dl>

      {times.length ? (
        <table className="mt-3 w-full text-right text-sm tabular-nums">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1.5 pl-2 text-left font-normal">
                <span className="sr-only">Number</span>
              </th>
              <th className="font-normal">Time</th>
              <th className="font-normal">ao5</th>
              <th className="font-normal">ao12</th>
              <th className="w-9">
                <span className="sr-only">Delete</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ time, ao5, ao12 }, index) => (
              <tr key={time.date}>
                <td className="pl-2 text-left text-muted">{times.length - index}</td>
                <td className="font-medium">{formatTime(time.ms)}</td>
                <td>{write(ao5)}</td>
                <td>{write(ao12)}</td>
                <td className="py-0.5">
                  <button
                    type="button"
                    aria-label={`Delete ${formatTime(time.ms)}`}
                    data-tooltip="Delete"
                    className="ml-auto grid size-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink"
                    onClick={() => setDeleting(time)}
                  >
                    <X size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-4 px-2 text-sm text-muted">Your times will show up here.</p>
      )}

      {dialog && (
        <SessionDialog
          session={dialog === "rename" ? session : null}
          sessions={all}
          onSave={save}
          onClose={() => setDialog(null)}
        />
      )}

      {deleting && (
        <Dialog
          title={deleting === "session" ? "Delete this session?" : "Delete this time?"}
          onClose={() => setDeleting(null)}
        >
          <p className="px-6 pb-6 text-sm wrap-anywhere">
            {deleting === "session"
              ? `"${session.name}" and its times (${times.length}) will be deleted.`
              : `${formatTime(deleting.ms)} will be deleted from "${session.name}".`}{" "}
            This can't be undone.
          </p>
          <div className="flex gap-2 border-t border-line px-6 py-4">
            <button type="button" className={primaryButtonClass} onClick={remove}>
              Delete
            </button>
            <button
              type="button"
              data-autofocus
              className={buttonClass}
              onClick={() => setDeleting(null)}
            >
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
