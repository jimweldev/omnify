import { useEffect, useState } from "react";
import { useSelector } from "@tanstack/react-form";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { buttonClass, iconButtonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { required, submitWith, useAppForm, validationLogic } from "./form";
import { KIND_ICON } from "./kindIcon";
import Segmented from "./Segmented";
import {
  clearSignIns,
  deleteCredential,
  saveCredential,
  SECRET_LABEL,
  signIn,
  USERNAME_LABEL,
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

const common = {
  name: required("Enter a name"),
  username: z.string(),
  url: z.string(),
  notes: z.string(),
  cookieNames: z.string(),
  expires: z.number().nullable(),
};
/** The secret isn't trimmed, because spaces can be part of it. */
const secret = (message: string) => z.string().min(1, message);
const SCHEMA = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("login"), ...common, secret: secret("Enter a password") }),
  z.object({ kind: z.literal("secret"), ...common, secret: secret("Enter a secret") }),
  z.object({
    kind: z.literal("client"),
    ...common,
    username: required("Enter a client ID"),
    secret: secret("Enter a client secret"),
  }),
  z.object({
    kind: z.literal("cookies"),
    ...common,
    url: required("Enter the website's address"),
    secret: secret("Sign in to get the cookies, or paste them"),
  }),
]);

const EMPTY: Credential = {
  kind: "login",
  name: "",
  username: "",
  secret: "",
  url: "",
  notes: "",
  cookieNames: "",
  expires: null,
};

/** `expires` is null if it isn't known or doesn't say when the sign-in ends. */
function describeCookies(count: number, expires: number | null, named: boolean) {
  const got = count === 1 ? "Got 1 cookie." : `Got ${count} cookies.`;
  if (expires === null) {
    const hint = named ? "" : " To be told when they expire, enter the names of the ones you need.";
    return `${got} Save to keep ${count === 1 ? "it" : "them"}.${hint}`;
  }
  const date = new Date(expires * 1000).toLocaleDateString(undefined, { dateStyle: "medium" });
  return `${got} ${count === 1 ? "It expires" : "The first one expires"} on ${date}. Save to keep ${count === 1 ? "it" : "them"}.`;
}

interface Props {
  /** The credential to edit, or null to add one. */
  editing: { id: string; credential: Credential } | null;
  onDone: (message?: string) => void;
}

export default function CredentialDialog({ editing, onDone }: Props) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signInStatus, setSignInStatus] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: editing?.credential ?? EMPTY,
    validationLogic,
    validators: { onDynamic: SCHEMA },
    onSubmit: ({ value }) =>
      run(async () => {
        await saveCredential(editing?.id ?? null, value);
        onDone("Credential saved");
      }),
  });
  const kind = useSelector(form.store, (state) => state.values.kind);
  const hasUrl = useSelector(form.store, (state) => !!state.values.url.trim());
  const usernameLabel = USERNAME_LABEL[kind];

  // Each type has its own fields, and a field that has just appeared has lost its message.
  useEffect(() => {
    form.validate("change");
  }, [form, kind]);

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

  const handleDelete = (id: string) =>
    run(async () => {
      if (await deleteCredential(id)) onDone("Credential deleted");
      else setBusy(false);
    });

  const handleSignIn = () =>
    run(async () => {
      setSignInStatus("Sign in, then close that window. Omnify gets the cookies when it closes.");
      try {
        const { url, cookieNames } = form.state.values;
        const cookies = await signIn(url, cookieNames);
        // Without names, this has every cookie of the website. The first to expire is then
        // often an unimportant one that lasts minutes, which says nothing about the sign-in.
        const named = !!cookieNames.trim();
        const expires = named ? cookies.expires : null;
        form.setFieldValue("secret", cookies.header);
        form.setFieldValue("expires", expires);
        setSignInStatus(describeCookies(cookies.count, expires, named));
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
    <form.AppField name="url">
      {(field) => (
        <field.Input
          label={kind === "cookies" ? "Website" : "URL (optional)"}
          placeholder={kind === "cookies" ? "https://" : undefined}
        />
      )}
    </form.AppField>
  );

  // Autofill and spell check are off so nothing typed here is stored or sent elsewhere.
  return (
    <Dialog
      title={editing ? "Edit credential" : "Add credential"}
      onClose={() => {
        if (!busy) onDone();
      }}
    >
      <form
        noValidate
        onSubmit={submitWith(form)}
        autoComplete="off"
        spellCheck={false}
      >
        <div className="space-y-5 px-6 pt-1 pb-6">
          <div>
            <Segmented
              label="Type"
              value={kind}
              options={KIND_OPTIONS}
              onChange={(value) => form.setFieldValue("kind", value)}
            />
            <p className="mt-2 text-sm text-muted">
              {KINDS.find(({ value }) => value === kind)?.hint}
            </p>
          </div>
          <form.AppField name="name">
            {(field) => <field.Input label="Name" data-autofocus />}
          </form.AppField>
          {usernameLabel && (
            <form.AppField name="username">
              {(field) => <field.Input label={usernameLabel} />}
            </form.AppField>
          )}
          {kind === "cookies" && (
            <>
              {urlField}
              <form.AppField name="cookieNames">
                {(field) => (
                  <field.Input
                    label="Cookie names (optional)"
                    placeholder="Separate with commas, or leave empty for all"
                  />
                )}
              </form.AppField>
              <div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`flex items-center gap-2 ${buttonClass}`}
                    disabled={busy || !hasUrl}
                    onClick={handleSignIn}
                  >
                    <LogIn size={16} aria-hidden="true" />
                    Sign in to get cookies
                  </button>
                  <button
                    type="button"
                    aria-description="Signs the sign-in window out of every website"
                    data-tooltip="Signs the sign-in window out of every website"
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
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <form.AppField
                name="secret"
                // The date belongs to the cookies that were there before.
                listeners={{ onChange: () => form.setFieldValue("expires", null) }}
              >
                {(field) => (
                  <field.Input
                    label={SECRET_LABEL[kind]}
                    type={visible ? "text" : "password"}
                    autoComplete="new-password"
                  />
                )}
              </form.AppField>
            </div>
            <button
              type="button"
              aria-label={visible ? "Hide" : "Show"}
              data-tooltip={visible ? "Hide" : "Show"}
              className={`mt-6.5 ${iconButtonClass}`}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {kind !== "cookies" && urlField}
          <form.AppField name="notes">
            {(field) => <field.TextArea label="Notes (optional)" rows={3} />}
          </form.AppField>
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
