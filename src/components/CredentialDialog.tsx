import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { buttonClass, iconButtonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import Field, { inputClass } from "./Field";
import { KIND_ICON } from "./kindIcon";
import Segmented from "./Segmented";
import {
  deleteCredential,
  saveCredential,
  SECRET_LABEL,
  USERNAME_LABEL,
  type Credential,
  type CredentialKind,
} from "../lib/vault";

const KINDS: { value: CredentialKind; label: string; hint: string }[] = [
  { value: "login", label: "Login", hint: "A username and password." },
  { value: "secret", label: "Secret", hint: "An API key, token or other single secret." },
  { value: "client", label: "Client ID", hint: "A client ID and client secret." },
];
const KIND_OPTIONS = KINDS.map((kind) => ({ ...kind, Icon: KIND_ICON[kind.value] }));

const EMPTY: Credential = {
  kind: "login",
  name: "",
  username: "",
  secret: "",
  url: "",
  notes: "",
};

interface Props {
  /** The credential to edit, or null to add one. */
  editing: { id: string; credential: Credential } | null;
  onDone: (message?: string) => void;
}

export default function CredentialDialog({ editing, onDone }: Props) {
  const [draft, setDraft] = useState(editing?.credential ?? EMPTY);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameLabel = USERNAME_LABEL[draft.kind];

  const change = (changes: Partial<Credential>) =>
    setDraft((current) => ({ ...current, ...changes }));

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError(String(reason));
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      await saveCredential(editing?.id ?? null, draft);
      onDone("Credential saved");
    });
  }

  const handleDelete = (id: string) =>
    run(async () => {
      if (await deleteCredential(id)) onDone("Credential deleted");
      else setBusy(false);
    });

  // Autofill and spell check are off so nothing typed here is stored or sent elsewhere.
  return (
    <Dialog
      title={editing ? "Edit credential" : "Add credential"}
      onClose={() => {
        if (!busy) onDone();
      }}
    >
      <form onSubmit={handleSubmit} autoComplete="off" spellCheck={false}>
        <div className="space-y-5 px-6 pt-1 pb-6">
          <div>
            <Segmented
              label="Type"
              value={draft.kind}
              options={KIND_OPTIONS}
              onChange={(kind) => change({ kind })}
            />
            <p className="mt-2 text-sm text-muted">
              {KINDS.find((kind) => kind.value === draft.kind)?.hint}
            </p>
          </div>
          <Field label="Name">
            <input
              className={inputClass}
              data-autofocus
              required
              value={draft.name}
              onChange={(event) => change({ name: event.target.value })}
            />
          </Field>
          {usernameLabel && (
            <Field label={usernameLabel}>
              <input
                className={inputClass}
                required={draft.kind === "client"}
                value={draft.username}
                onChange={(event) => change({ username: event.target.value })}
              />
            </Field>
          )}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field label={SECRET_LABEL[draft.kind]}>
                <input
                  className={inputClass}
                  type={visible ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={draft.secret}
                  onChange={(event) => change({ secret: event.target.value })}
                />
              </Field>
            </div>
            <button
              type="button"
              aria-label={visible ? "Hide" : "Show"}
              title={visible ? "Hide" : "Show"}
              className={iconButtonClass}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <Field label="URL (optional)">
            <input
              className={inputClass}
              value={draft.url}
              onChange={(event) => change({ url: event.target.value })}
            />
          </Field>
          <Field label="Notes (optional)">
            <textarea
              className={inputClass}
              rows={3}
              value={draft.notes}
              onChange={(event) => change({ notes: event.target.value })}
            />
          </Field>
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
          <button type="button" className={buttonClass} disabled={busy} onClick={() => onDone()}>
            Cancel
          </button>
          {editing && (
            <button
              type="button"
              className={`ml-auto text-work-text ${buttonClass}`}
              disabled={busy}
              onClick={() => handleDelete(editing.id)}
            >
              Delete…
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
