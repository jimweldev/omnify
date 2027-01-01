import { useCallback, useEffect, useRef, useState } from "react";
import { NotebookPen, Plus } from "lucide-react";
import { buttonClass, iconButtonClass, primaryButtonClass } from "../components/buttons";
import Dialog from "../components/Dialog";
import NoteEditor from "../components/NoteEditor";
import SearchInput from "../components/SearchInput";
import {
  deleteNote,
  getNote,
  listNotes,
  saveNote,
  type Note,
  type NoteDraft,
  type NoteSummary,
} from "../lib/notes";

/** The time for today's notes, otherwise the date. */
function formatUpdated(date: Date) {
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

const newNote = (): Note => ({ id: crypto.randomUUID(), title: "", content: null });

export default function NotesPage() {
  const [items, setItems] = useState<NoteSummary[] | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [search, setSearch] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requested = useRef<string>(undefined);
  const deleted = useRef(new Set<string>());

  const open = useCallback(async (id: string) => {
    requested.current = id;
    try {
      const opened = await getNote(id);
      // Another note may have been picked in the meantime.
      if (requested.current === id) setNote(opened);
    } catch (reason) {
      setError(`Couldn't open the note: ${reason}`);
    }
  }, []);

  useEffect(() => {
    listNotes().then(
      (notes) => {
        setItems(notes);
        if (notes[0]) open(notes[0].id);
      },
      (reason) => setError(`Couldn't load your notes: ${reason}`),
    );
  }, [open]);

  function add() {
    const created = newNote();
    requested.current = created.id;
    setSearch("");
    setNote(created);
  }

  const save = useCallback(async (draft: NoteDraft) => {
    if (deleted.current.has(draft.id)) return true;
    try {
      await saveNote(draft);
    } catch (reason) {
      setError(`Couldn't save the note: ${reason}`);
      return false;
    }
    setError(null);
    const { id, title, text } = draft;
    setItems((current) => [
      { id, title, text, updatedAt: new Date() },
      ...(current ?? []).filter((item) => item.id !== id),
    ]);
    return true;
  }, []);

  async function remove(id: string) {
    setConfirming(false);
    deleted.current.add(id);
    try {
      await deleteNote(id);
    } catch (reason) {
      deleted.current.delete(id);
      setError(`Couldn't delete the note: ${reason}`);
      return;
    }
    const rest = (items ?? []).filter((item) => item.id !== id);
    setItems((current) => (current ?? []).filter((item) => item.id !== id));
    setNote(null);
    if (rest[0]) open(rest[0].id);
  }

  const query = search.trim().toLowerCase();
  const shown = items?.filter((item) =>
    `${item.title}\n${item.text}`.toLowerCase().includes(query),
  );

  return (
    <div className="flex h-full">
      <section aria-label="All notes" className="flex w-60 shrink-0 flex-col border-r border-line">
        <div className="flex items-center justify-between pt-6 pr-3 pl-5">
          <h1 className="font-display text-xl font-semibold">Notes</h1>
          <button
            type="button"
            aria-label="New note"
            data-tooltip="New note"
            className={iconButtonClass}
            onClick={add}
          >
            <Plus size={18} />
          </button>
        </div>
        {!!items?.length && (
          <div className="px-3 pt-3">
            <SearchInput label="Search notes" value={search} onChange={setSearch} />
          </div>
        )}
        <ul className="mt-3 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pt-1 pb-3">
          {shown?.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-current={note?.id === item.id ? "true" : undefined}
                onClick={() => open(item.id)}
                className={`w-full rounded-lg px-3 py-2 text-left ${
                  note?.id === item.id ? "bg-hover" : "hover:bg-hover/50"
                }`}
              >
                <span className="block truncate text-sm font-medium">
                  {item.title.trim() || item.text.trim().split("\n")[0] || "Untitled note"}
                </span>
                <span className="block truncate text-xs text-muted">
                  {formatUpdated(item.updatedAt)} {item.text.slice(0, 100)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!!items?.length && !shown?.length && (
          <p className="px-5 pb-5 text-sm text-muted">No notes match "{search}".</p>
        )}
      </section>

      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <p role="alert" className="px-8 pt-4 text-sm text-work-text select-text">
            {error}
          </p>
        )}
        {note ? (
          <NoteEditor
            key={note.id}
            note={note}
            onSave={save}
            onDelete={() => setConfirming(true)}
          />
        ) : (
          items?.length === 0 && (
            <div className="m-auto flex flex-col items-center p-8 text-center">
              <NotebookPen
                size={36}
                strokeWidth={1.5}
                className="text-muted"
                aria-hidden="true"
              />
              <h2 className="mt-4 font-display text-lg font-semibold">No notes yet</h2>
              <p className="mt-1 max-w-xs text-sm text-muted">
                Notes save as you type. Keep passwords and API keys in the vault, because notes
                aren't encrypted.
              </p>
              <button type="button" className={`mt-5 ${primaryButtonClass}`} onClick={add}>
                New note
              </button>
            </div>
          )
        )}
      </div>

      {confirming && note && (
        <Dialog title="Delete this note?" onClose={() => setConfirming(false)}>
          <p className="px-6 pb-6 text-sm">This permanently deletes the note from Omnify.</p>
          <div className="flex gap-2 border-t border-line px-6 py-4">
            <button type="button" className={primaryButtonClass} onClick={() => remove(note.id)}>
              Delete
            </button>
            <button
              type="button"
              data-autofocus
              className={buttonClass}
              onClick={() => setConfirming(false)}
            >
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
