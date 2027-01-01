import { useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import {
  ALL_DAYS,
  DAYS,
  deleteDaily,
  formatTime,
  saveDaily,
  testRequests,
  type ApiRequest,
  type DailyTask,
  type Reply,
} from "../lib/daily";
import { removeRequest } from "../lib/requestValues";
import { listCredentials, type CredentialSummary } from "../lib/vault";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import Field, { inputClass } from "./Field";
import RequestFields from "./RequestFields";
import Switch from "./Switch";

const EMPTY_REQUEST: ApiRequest = {
  method: "POST",
  url: "",
  headers: "",
  body: "",
  checkField: "",
  checkValues: "",
};

interface Props {
  /** The task to edit, or null to add one. */
  task: DailyTask | null;
  onDone: () => void;
  onClose: () => void;
}

interface SwitchRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function SwitchRow({ label, description, checked, onChange }: SwitchRowProps) {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-sm text-muted">{description}</p>
      </div>
      <Switch label={label} checked={checked} onChange={onChange} />
    </div>
  );
}

export default function DailyDialog({ task, onDone, onClose }: Props) {
  const [name, setName] = useState(task?.name ?? "");
  const [time, setTime] = useState(task?.time ?? "09:00");
  const [days, setDays] = useState(task?.days ?? ALL_DAYS);
  const [requests, setRequests] = useState(task?.requests ?? []);
  const [autoSend, setAutoSend] = useState(task?.autoSend ?? true);
  const [sendLate, setSendLate] = useState(task?.sendLate ?? false);
  const [credentials, setCredentials] = useState<CredentialSummary[]>([]);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listCredentials().then(setCredentials, (reason) =>
      setError(`Couldn't load the vault: ${reason}`),
    );
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError(String(reason));
    }
    setBusy(false);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      await saveDaily(task?.id ?? null, { name, time, days, requests, autoSend, sendLate });
      onDone();
    });
  }

  const handleTest = () =>
    run(async () => {
      setReplies([]);
      setReplies(await testRequests(task?.id ?? null, requests));
    });

  return (
    <Dialog
      title={task ? "Edit daily task" : "Add daily task"}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={handleSubmit} autoComplete="off">
        <div className="space-y-5 px-6 pt-1 pb-6">
          <Field label="Name">
            <input
              data-autofocus
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </Field>

          <Field label="Time">
            <input
              type="time"
              required
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className={`${inputClass} max-w-36`}
            />
          </Field>

          <div role="group" aria-label="Days">
            <span className="mb-1.5 block text-sm font-medium">Days</span>
            <div className="flex gap-1.5">
              {DAYS.map((day, index) => {
                const bit = 1 << index;
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={day}
                    aria-pressed={!!(days & bit)}
                    title={day}
                    onClick={() => setDays(days ^ bit)}
                    className={`h-9 flex-1 rounded-lg border text-sm font-medium ${
                      days & bit
                        ? "border-ink bg-ink text-surface"
                        : "border-line text-muted hover:bg-hover hover:text-ink"
                    }`}
                  >
                    {day.slice(0, 2)}
                  </button>
                );
              })}
            </div>
          </div>

          <section aria-label="API requests">
            <h3 className="text-sm font-medium">API requests (optional)</h3>
            <p className="mt-1 text-sm text-muted">
              Sent in order. Each one can use the vault and the responses before it. If one fails,
              the rest are skipped. If all of them work, the task is marked as done for the day.
            </p>
            {requests.length > 0 && (
              <div className="mt-3 divide-y divide-line rounded-xl border border-line px-4">
                <SwitchRow
                  label="Send automatically"
                  description={
                    autoSend
                      ? "Sent at the same time as the reminder."
                      : "You're only reminded. Send them yourself from the list."
                  }
                  checked={autoSend}
                  onChange={setAutoSend}
                />
                {autoSend && (
                  <SwitchRow
                    label="Send late if missed"
                    description={
                      sendLate
                        ? `If Omnify isn't open at ${time ? formatTime(time) : "that time"}, they're sent when you open it later that day.`
                        : "If Omnify opens more than 5 minutes late, they're skipped that day."
                    }
                    checked={sendLate}
                    onChange={setSendLate}
                  />
                )}
              </div>
            )}
            <div className="mt-3 space-y-3">
              {requests.map((request, index) => (
                <RequestFields
                  key={index}
                  number={index + 1}
                  request={request}
                  credentials={credentials}
                  earlier={requests.slice(0, index).map((_, i) => replies[i]?.fields ?? [])}
                  reply={replies[index]}
                  onChange={(changed) =>
                    setRequests(requests.map((item, i) => (i === index ? changed : item)))
                  }
                  onRemove={() => {
                    setRequests(removeRequest(requests, index));
                    setReplies([]);
                  }}
                />
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className={`flex items-center gap-2 ${buttonClass}`}
                onClick={() => setRequests([...requests, EMPTY_REQUEST])}
              >
                <Plus size={16} aria-hidden="true" />
                Add request
              </button>
              {requests.length > 0 && (
                <button
                  type="button"
                  title="Sends the requests now and shows the responses"
                  className={buttonClass}
                  disabled={busy}
                  onClick={handleTest}
                >
                  Test requests
                </button>
              )}
            </div>
          </section>
        </div>

        {error && (
          <p role="alert" className="px-6 pb-4 text-sm text-work-text select-text">
            {error}
          </p>
        )}

        <div className="flex gap-2 border-t border-line px-6 py-4">
          <button type="submit" className={primaryButtonClass} disabled={busy}>
            Save
          </button>
          <button type="button" className={buttonClass} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          {task && (
            <button
              type="button"
              className={`ml-auto text-work-text ${buttonClass}`}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await deleteDaily(task.id);
                  onDone();
                })
              }
            >
              Delete
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
