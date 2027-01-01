import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { toast } from "sonner";
import { buttonClass, iconButtonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import Field, { inputClass } from "./Field";
import { KIND_ICON } from "./kindIcon";
import Segmented from "./Segmented";
import {
  clearSignIns,
  deleteCredential,
  saveCredential,
  SECRET_LABEL,
  signIn,
  USERNAME_LABEL,
  type Cookies,
  type Credential,
  type CredentialKind,
} from "../lib/vault";

const KINDS: { value: CredentialKind; label: string; hint: string }[] = [
  { value: "login", label: "Login", hint: "A username and password." },
  { value: "secret", label: "Secret", hint: "An API key, token or other single secret." },
  { value: "client", label: "Client ID", hint: "A client ID and client secret." },
  { value: "cookies", label: "Cookies", hint: "A website's cookies, for requests that need you signed in." },
];
const KIND_OPTIONS = KINDS.map((kind) => ({ ...kind, Icon: KIND_ICON[kind.value] }));

const EMPTY: Credential = {
  kind: "login",
  name: "",
  username: "",
  secret: "",
  url: "",
  notes: "",
  cookieNames: "",
};

function describeCookies({ count, expires }: Cookies) {
  const got = count === 1 ? "Got 1 cookie." : `Got ${count} cookies.`;
  if (expires === null) return `${got} Save to keep ${count === 1 ? "it" : "them"}.`;
  const date = new Date(expires * 1000).toLocaleDateString(undefined, { dateStyle: "medium" });
  return `${got} ${count === 1 ? "It expires" : "The first one expires"} on ${date}. Save to keep ${count === 1 ? "it" : "them"}.`;
}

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
  const [signInStatus, setSignInStatus] = useState<string | null>(null);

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

  const handleSignIn = () =>
    run(async () => {
      setSignInStatus("Sign in, then close that window. Omnify gets the cookies when it closes.");
      try {
        const cookies = await signIn(draft.url, draft.cookieNames);
        change({ secret: cookies.header });
        setSignInStatus(describeCookies(cookies));
      } catch (reason) {
        setSignInStatus(null);
        throw reason;
      }
      setBusy(false);
    });

  const handleClearSignIns = () =>
    run(async () => {
      await clearSignIns();
      toast.success("Sign-in window cleared", { description: "Cookies in the vault are kept." });
      setBusy(false);
    });

  const urlField = (
    <Field label={draft.kind === "cookies" ? "Website" : "URL (optional)"}>
      <input
        className={inputClass}
        required={draft.kind === "cookies"}
        placeholder={draft.kind === "cookies" ? "https://" : undefined}
        value={draft.url}
        onChange={(event) => change({ url: event.target.value })}
      />
    </Field>
  );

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
          {draft.kind === "cookies" && (
            <>
              {urlField}
              <Field label="Cookie names (optional)">
                <input
                  className={inputClass}
                  placeholder="Separate with commas, or leave empty for all"
                  value={draft.cookieNames}
                  onChange={(event) => change({ cookieNames: event.target.value })}
                />
              </Field>
              <div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`flex items-center gap-2 ${buttonClass}`}
                    disabled={busy || !draft.url.trim()}
                    onClick={handleSignIn}
                  >
                    <LogIn size={16} aria-hidden="true" />
                    Sign in to get cookies
                  </button>
                  <button
                    type="button"
                    title="Signs the sign-in window out of every website"
                    className={buttonClass}
                    disabled={busy}
                    onClick={handleClearSignIns}
                  >
                    Clear sign-ins
                  </button>
                </div>
                <p role="status" className="mt-2 text-sm text-muted">
                  {signInStatus ??
                    "Opens the website in its own window, which stays signed in on this PC. Omnify doesn't read your password."}
                </p>
              </div>
            </>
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
          {draft.kind !== "cookies" && urlField}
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
