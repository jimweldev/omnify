import { useCallback, useEffect, useRef, useState } from "react";
import { FolderPlus, NotebookPen, Plus } from "lucide-react";
import { buttonClass, iconButtonClass, primaryButtonClass } from "../components/buttons";
import Dialog from "../components/Dialog";
import FolderDialog from "../components/FolderDialog";
import NoteEditor from "../components/NoteEditor";
import NoteList from "../components/NoteList";
import SearchInput from "../components/SearchInput";
import {
  deleteFolder,
  deleteNote,
  getNote,
  listFolders,
  listNotes,
  placeNote,
  saveFolder,
  saveNote,
  sortFolders,
  type Folder,
  type Note,
  type NoteDraft,
  type NoteSummary,
  type Place,
} from "../lib/notes";
import { deleteUnusedImages } from "../lib/noteImages";

/** Adds a folder unless `folder` is set. `noteId` is a note to put in the new folder. */
type OpenFolderDialog = { folder: Folder | null; noteId?: string };

const NO_PLACE: Place = { folderId: null, pinned: false };

export default function NotesPage() {
  const [items, setItems] = useState<NoteSummary[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [note, setNote] = useState<Note | null>(null);
  const [folderDialog, setFolderDialog] = useState<OpenFolderDialog | null>(null);
  const [search, setSearch] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requested = useRef<string>(undefined);
  const deleted = useRef(new Set<string>());
  // By note id. A new note is only saved once it has text, and then needs its place.
  const places = useRef(new Map<string, Place>());

  const open = useCallback(async (id: string) => {
    requested.current = id;
    try {
      const opened = await getNote(id);
      places.current.set(id, { folderId: opened.folderId, pinned: opened.pinned });
      // Another note may have been picked in the meantime.
      if (requested.current === id) setNote(opened);
    } catch (reason) {
      setError(`Couldn't open the note: ${reason}`);
    }
  }, []);

  useEffect(() => {
    deleteUnusedImages().catch(console.error);
    Promise.all([listNotes(), listFolders()]).then(
      ([notes, folders]) => {
        setItems(notes);
        setFolders(folders);
        if (notes[0]) open(notes[0].id);
      },
      (reason) => setError(`Couldn't load your notes: ${reason}`),
    );
  }, [open]);

  function add(folderId: string | null = null) {
    const place = { ...NO_PLACE, folderId };
    const created: Note = { id: crypto.randomUUID(), title: "", content: null, ...place };
    places.current.set(created.id, place);
    requested.current = created.id;
    setSearch("");
    setNote(created);
  }

  const save = useCallback(async (draft: NoteDraft) => {
    if (deleted.current.has(draft.id)) return true;
    try {
      await saveNote(draft, places.current.get(draft.id) ?? NO_PLACE);
    } catch (reason) {
      setError(`Couldn't save the note: ${reason}`);
      return false;
    }
    setError(null);
    const { id, title, text } = draft;
    const place = places.current.get(id) ?? NO_PLACE;
    setItems((current) => [
      { id, title, text, updatedAt: new Date(), ...place },
      ...(current ?? []).filter((item) => item.id !== id),
    ]);
    return true;
  }, []);

  function showPlace(id: string, place: Place) {
    places.current.set(id, place);
    setNote((current) => (current?.id === id ? { ...current, ...place } : current));
    setItems(
      (current) => current && current.map((item) => (item.id === id ? { ...item, ...place } : item)),
    );
  }

  async function move(id: string, changes: Partial<Place>) {
    const before = places.current.get(id) ?? NO_PLACE;
    const place = { ...before, ...changes };
    showPlace(id, place);
    try {
      await placeNote(id, place);
    } catch (reason) {
      showPlace(id, before);
      setError(`Couldn't move the note: ${reason}`);
    }
  }

  async function changeFolder(name: string) {
    if (!folderDialog) return;
    const folder = { id: folderDialog.folder?.id ?? crypto.randomUUID(), name };
    setFolderDialog(null);
    try {
      await saveFolder(folder);
    } catch (reason) {
      setError(`Couldn't save the folder: ${reason}`);
      return;
    }
    setError(null);
    setFolders((current) =>
      sortFolders([...current.filter(({ id }) => id !== folder.id), folder]),
    );
    if (folderDialog.noteId) await move(folderDialog.noteId, { folderId: folder.id });
  }

  async function removeFolder(id: string) {
    setFolderDialog(null);
    try {
      await deleteFolder(id);
    } catch (reason) {
      setError(`Couldn't delete the folder: ${reason}`);
      return;
    }
    setError(null);
    setFolders((current) => current.filter((folder) => folder.id !== id));
    for (const [noteId, place] of places.current) {
      if (place.folderId === id) places.current.set(noteId, { ...place, folderId: null });
    }
    const leave = <T extends Place>(item: T) =>
      item.folderId === id ? { ...item, folderId: null } : item;
    setNote((current) => current && leave(current));
    setItems((current) => current && current.map(leave));
  }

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
          <div className="flex">
            <button
              type="button"
              aria-label="New folder"
              data-tooltip="New folder"
              className={iconButtonClass}
              onClick={() => setFolderDialog({ folder: null })}
            >
              <FolderPlus size={18} />
            </button>
            <button
              type="button"
              aria-label="New note"
              data-tooltip="New note"
              className={iconButtonClass}
              onClick={() => add()}
            >
              <Plus size={18} />
            </button>
          </div>
        </div>
        {!!items?.length && (
          <div className="px-3 pt-3">
            <SearchInput label="Search notes" value={search} onChange={setSearch} />
          </div>
        )}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-3">
          {shown && (
            <NoteList
              notes={shown}
              folders={folders}
              openId={note?.id}
              searching={!!query}
              onOpen={open}
              onAdd={add}
              onEditFolder={(folder) => setFolderDialog({ folder })}
            />
          )}
        </div>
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
            folders={folders}
            onPlace={(changes) => move(note.id, changes)}
            onNewFolder={() => setFolderDialog({ folder: null, noteId: note.id })}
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
              <button type="button" className={`mt-5 ${primaryButtonClass}`} onClick={() => add()}>
                New note
              </button>
            </div>
          )
        )}
      </div>

      {folderDialog && (
        <FolderDialog
          folder={folderDialog.folder}
          folders={folders}
          onSave={changeFolder}
          onDelete={() => folderDialog.folder && removeFolder(folderDialog.folder.id)}
          onClose={() => setFolderDialog(null)}
        />
      )}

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
