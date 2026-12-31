import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { iconButtonClass, primaryButtonClass } from "../components/buttons";
import CredentialDialog from "../components/CredentialDialog";
import { KIND_ICON } from "../components/kindIcon";
import SearchInput from "../components/SearchInput";
import {
  copyCredential,
  deleteCredential,
  getCredential,
  listCredentials,
  SECRET_LABEL,
  USERNAME_LABEL,
  type Credential,
  type CredentialKind,
  type CredentialSummary,
} from "../lib/vault";

/** The open dialog. It adds a credential unless `editing` is set. */
type OpenDialog = { editing: { id: string; credential: Credential } | null };

function matches(item: CredentialSummary, search: string) {
  if (item.status === "unreadable") return !search;
  return [item.name, item.username, item.url].some((text) =>
    text.toLowerCase().includes(search),
  );
}

/** "Client ID" becomes "client ID", for use inside a sentence. */
const inSentence = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);

function KindIcon({ kind }: { kind: CredentialKind }) {
  const Icon = KIND_ICON[kind];
  return <Icon size={18} className="shrink-0 text-muted" aria-hidden="true" />;
}

export default function VaultPage() {
  const [items, setItems] = useState<CredentialSummary[] | null>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Runs an action and shows its message or error above the list. */
  const attempt = useCallback(async (action: () => Promise<string | void>) => {
    setMessage(null);
    setError(null);
    try {
      setMessage((await action()) || null);
    } catch (reason) {
      setError(String(reason));
    }
  }, []);

  const load = useCallback(async () => setItems(await listCredentials()), []);

  useEffect(() => {
    attempt(load);
  }, [attempt, load]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  const add = () => setDialog({ editing: null });
  const edit = (id: string) =>
    attempt(async () => {
      const credential = await getCredential(id);
      setDialog({ editing: { id, credential } });
    });
  const remove = (id: string) =>
    attempt(async () => {
      if (!(await deleteCredential(id))) return;
      await load();
      return "Credential deleted";
    });
  const copy = (id: string, field: "username" | "secret", label: string) =>
    attempt(async () => {
      await copyCredential(id, field);
      return `${label} copied. It clears from the clipboard in 30 seconds.`;
    });

  const shown = items?.filter((item) => matches(item, search.trim().toLowerCase()));

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">Vault</h1>
        {!!items?.length && (
          <button
            type="button"
            className={`flex items-center gap-2 ${primaryButtonClass}`}
            onClick={add}
          >
            <Plus size={16} aria-hidden="true" />
            Add credential
          </button>
        )}
      </div>

      <p role="status" className="mt-2 min-h-5 text-sm text-muted">
        {message}
      </p>
      {error && (
        <p role="alert" className="text-sm text-work-text select-text">
          {error}
        </p>
      )}

      {items?.length === 0 && (
        <div className="mt-20 flex flex-col items-center text-center">
          <KeyRound size={36} strokeWidth={1.5} className="text-muted" aria-hidden="true" />
          <h2 className="mt-4 font-display text-lg font-semibold">No credentials yet</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Save logins, API keys and other secrets here. They are encrypted, and only your Windows
            account on this PC can read them.
          </p>
          <button type="button" className={`mt-5 ${primaryButtonClass}`} onClick={add}>
            Add credential
          </button>
        </div>
      )}

      {!!items?.length && (
        <>
          <div className="mt-3">
            <SearchInput label="Search the vault" value={search} onChange={setSearch} />
          </div>

          {shown?.length ? (
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line px-5">
              {shown.map((item) => (
                <li key={item.id} className="flex items-center gap-4 py-3">
                  {item.status === "unreadable" ? (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">Can't be read on this PC</p>
                        <p className="text-sm text-muted">
                          It was saved on another PC or Windows account.
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Delete unreadable credential"
                        title="Delete"
                        className={iconButtonClass}
                        onClick={() => remove(item.id)}
                      >
                        <Trash2 size={17} />
                      </button>
                    </>
                  ) : (
                    <>
                      <KindIcon kind={item.kind} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.name}</p>
                        <p className="truncate text-sm text-muted">
                          {[item.username, item.url].filter(Boolean).join(", ") ||
                            SECRET_LABEL[item.kind]}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {USERNAME_LABEL[item.kind] && item.username && (
                          <button
                            type="button"
                            aria-label={`Copy ${inSentence(USERNAME_LABEL[item.kind])} for ${item.name}`}
                            title={`Copy ${inSentence(USERNAME_LABEL[item.kind])}`}
                            className={iconButtonClass}
                            onClick={() => copy(item.id, "username", USERNAME_LABEL[item.kind])}
                          >
                            <UserRound size={17} />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Copy ${inSentence(SECRET_LABEL[item.kind])} for ${item.name}`}
                          title={`Copy ${inSentence(SECRET_LABEL[item.kind])}`}
                          className={iconButtonClass}
                          onClick={() => copy(item.id, "secret", SECRET_LABEL[item.kind])}
                        >
                          <Copy size={17} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${item.name}`}
                          title="Edit"
                          className={iconButtonClass}
                          onClick={() => edit(item.id)}
                        >
                          <Pencil size={17} />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-8 text-center text-sm text-muted">Nothing matches "{search}".</p>
          )}
        </>
      )}

      {dialog && (
        <CredentialDialog
          editing={dialog.editing}
          onDone={(done) => {
            setDialog(null);
            if (!done) return;
            attempt(async () => {
              await load();
              return done;
            });
          }}
        />
      )}
    </div>
  );
}
