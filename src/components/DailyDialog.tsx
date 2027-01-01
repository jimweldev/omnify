import { useEffect, useId, useState } from "react";
import { useSelector } from "@tanstack/react-form";
import { Plus } from "lucide-react";
import { z } from "zod";
import {
  ALL_DAYS,
  DAYS,
  deleteDaily,
  formatTime,
  METHODS,
  saveDaily,
  testRequests,
  type ApiRequest,
  type DailyDraft,
  type DailyTask,
  type Reply,
} from "../lib/daily";
import { removeRequest } from "../lib/requestValues";
import { showTrashed } from "../lib/toast";
import { listCredentials, type CredentialSummary } from "../lib/vault";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { errorProps, FieldError } from "./Field";
import { errorOf, required, submitWith, useAppForm, validationLogic } from "./form";
import RequestFields from "./RequestFields";
import Switch from "./Switch";

/** What the values can be filled in with is checked in src-tauri/src/request.rs. */
const REQUEST_SCHEMA = z
  .object({
    method: z.enum(METHODS),
    url: required("Enter a URL").regex(
      /^https?:\/\/./i,
      "Enter a full URL, starting with https://",
    ),
    headers: z.string(),
    body: z.string(),
    checkField: z.string().trim(),
    checkValues: z.string().trim(),
  })
  .superRefine(({ checkField, checkValues }, context) => {
    if (checkValues && !checkField) {
      context.addIssue({
        code: "custom",
        path: ["checkField"],
        message: "Enter the response field, or clear the value",
      });
    } else if (checkField && !checkValues) {
      context.addIssue({
        code: "custom",
        path: ["checkValues"],
        message: "Enter the value, or clear the response field",
      });
    }
  });
const SCHEMA = z.object({
  name: required("Enter a name"),
  time: required("Enter a time"),
  days: z.number().min(1, "Choose at least one day"),
  requests: z.array(REQUEST_SCHEMA),
  autoSend: z.boolean(),
  sendLate: z.boolean(),
});

const EMPTY_REQUEST: ApiRequest = {
  method: "POST",
  url: "",
  headers: "",
  body: "",
  checkField: "",
  checkValues: "",
};

const EMPTY: DailyDraft = {
  name: "",
  time: "09:00",
  days: ALL_DAYS,
  requests: [],
  autoSend: true,
  sendLate: false,
};

/** Only what the form edits. A saved task also has its state, such as the last run. */
const draftOf = ({ name, time, days, requests, autoSend, sendLate }: DailyDraft): DailyDraft => ({
  name,
  time,
  days,
  requests,
  autoSend,
  sendLate,
});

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
  const [credentials, setCredentials] = useState<CredentialSummary[]>([]);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Another load of the list while the dialog is open must not reset the form.
  const [defaultValues] = useState(() => draftOf(task ?? EMPTY));
  const form = useAppForm({
    defaultValues,
    validationLogic,
    validators: { onDynamic: SCHEMA },
    onSubmit: ({ value }) =>
      run(async () => {
        await saveDaily(task?.id ?? null, value);
        onDone();
      }),
  });
  const { time, requests, autoSend, sendLate } = useSelector(
    form.store,
    (state) => state.values,
  );
  const daysErrorId = useId();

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
      <form noValidate onSubmit={submitWith(form)} autoComplete="off">
        <div className="space-y-5 px-6 pt-1 pb-6">
          <form.AppField name="name">
            {(field) => <field.Input label="Name" data-autofocus />}
          </form.AppField>

          <form.AppField name="time">
            {(field) => <field.Input label="Time" type="time" className="max-w-36" />}
          </form.AppField>

          <form.Field name="days">
            {({ state, handleChange }) => (
              <div
                role="group"
                aria-label="Days"
                tabIndex={-1}
                className="outline-none"
                {...errorProps(daysErrorId, errorOf(state))}
              >
                <span className="mb-1.5 block text-sm font-medium">Days</span>
                <div className="flex gap-1.5">
                  {DAYS.map((day, index) => {
                    const bit = 1 << index;
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-label={day}
                        aria-pressed={!!(state.value & bit)}
                        data-tooltip={day}
                        onClick={() => handleChange(state.value ^ bit)}
                        className={`h-9 flex-1 rounded-lg border text-sm font-medium ${
                          state.value & bit
                            ? "border-ink bg-ink text-surface"
                            : "border-line text-muted hover:bg-hover hover:text-ink"
                        }`}
                      >
                        {day.slice(0, 2)}
                      </button>
                    );
                  })}
                </div>
                <FieldError id={daysErrorId} message={errorOf(state)} />
              </div>
            )}
          </form.Field>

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
                  onChange={(checked) => form.setFieldValue("autoSend", checked)}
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
                    onChange={(checked) => form.setFieldValue("sendLate", checked)}
                  />
                )}
              </div>
            )}
            <div className="mt-3 space-y-3">
              {requests.map((_, index) => (
                <RequestFields
                  key={index}
                  form={form}
                  index={index}
                  credentials={credentials}
                  earlier={requests.slice(0, index).map((_, i) => replies[i]?.fields ?? [])}
                  reply={replies[index]}
                  onRemove={() => {
                    form.setFieldValue("requests", removeRequest(requests, index));
                    setReplies([]);
                  }}
                />
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className={`flex items-center gap-2 ${buttonClass}`}
                onClick={() => form.pushFieldValue("requests", EMPTY_REQUEST)}
              >
                <Plus size={16} aria-hidden="true" />
                Add request
              </button>
              {requests.length > 0 && (
                <button
                  type="button"
                  aria-description="Sends the requests now and shows the responses"
                  data-tooltip="Sends the requests now and shows the responses"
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
                  showTrashed("Daily task", { kind: "daily", id: task.id });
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
