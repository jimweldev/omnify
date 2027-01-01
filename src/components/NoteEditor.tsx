import { useCallback, useEffect, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import Highlight from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import TextAlign from "@tiptap/extension-text-align";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Folder as FolderIcon, Pin, Trash2 } from "lucide-react";
import type { Folder, Note, NoteDraft, Place } from "../lib/notes";
import { NoteImage } from "./noteImage";
import { TABLE_EXTENSIONS } from "./noteTable";
import NoteToolbar from "./NoteToolbar";
import TableControls from "./TableControls";

const SAVE_DELAY = 500;
/** The option that adds a folder. Folder ids are UUIDs, so it can't be one of them. */
const NEW_FOLDER = "new";

const EXTENSIONS = [
  StarterKit.configure({ link: { openOnClick: false } }),
  Highlight,
  NoteImage,
  ...TABLE_EXTENSIONS,
  TaskList,
  TaskItem.configure({ nested: true }),
  TextAlign.configure({ types: ["heading", "paragraph", "image"] }),
];

const linkAt = (event: MouseEvent) =>
  event.target instanceof Element ? event.target.closest("a") : null;

/** Links open in the default browser, never in Omnify's own window. */
function handleLinkClick(event: MouseEvent) {
  const link = linkAt(event);
  if (!link) return false;
  event.preventDefault();
  if (!event.ctrlKey) return false;
  openUrl(link.href).catch(console.error);
  return true;
}

interface Props {
  note: Note;
  folders: Folder[];
  onPlace: (changes: Partial<Place>) => void;
  /** Asks for a new folder and puts the note in it. */
  onNewFolder: () => void;
  /** Resolves to false if the draft couldn't be saved. */
  onSave: (draft: NoteDraft) => Promise<boolean>;
  onDelete: () => void;
}

/** Saves shortly after typing stops. Give it the note's id as `key`. */
export default function NoteEditor({
  note,
  folders,
  onPlace,
  onNewFolder,
  onSave,
  onDelete,
}: Props) {
  const [title, setTitle] = useState(note.title);
  const titleInput = useRef<HTMLInputElement>(null);
  const unsaved = useRef<NoteDraft | null>(null);
  const timer = useRef<number>(undefined);
  const save = useRef(onSave);

  useEffect(() => {
    save.current = onSave;
  }, [onSave]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const draft = unsaved.current;
    if (!draft) return;
    unsaved.current = null;
    // Keep a failed draft for the next try, unless there is a newer one.
    if (!(await save.current(draft))) unsaved.current ??= draft;
  }, []);

  function changed(editor: Editor, title: string) {
    unsaved.current = {
      id: note.id,
      title,
      content: editor.getJSON(),
      text: editor.getText({ blockSeparator: "\n" }),
    };
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY);
  }

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: note.content,
    editorProps: {
      attributes: { "aria-label": "Note", class: "note-content" },
      handleDOMEvents: {
        click: (_view, event) => handleLinkClick(event),
        // On the editor itself, because changing a link's own element would edit the note.
        mouseover: (view, event) => {
          view.dom.title = linkAt(event) ? "Ctrl+click to open" : "";
          return false;
        },
        auxclick: (_view, event) => {
          if (linkAt(event)) event.preventDefault();
          return false;
        },
      },
    },
    onUpdate: ({ editor }) => changed(editor, title),
  });

  // Don't wait for the delay when leaving the note, hiding the window or opening the tray menu.
  useEffect(() => {
    window.addEventListener("blur", flush);
    return () => {
      window.removeEventListener("blur", flush);
      flush();
    };
  }, [flush]);

  const isNew = note.content === null;
  useEffect(() => {
    if (isNew) titleInput.current?.focus();
  }, [isNew]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-2">
        <NoteToolbar editor={editor} />
        <div className="flex shrink-0 gap-0.5">
          <button
            type="button"
            aria-label="Pin note"
            aria-pressed={note.pinned}
            data-tooltip={note.pinned ? "Unpin" : "Pin to the top"}
            className={`grid size-8 place-items-center rounded-md ${
              note.pinned ? "bg-ink text-surface" : "text-muted hover:bg-hover hover:text-ink"
            }`}
            onClick={() => onPlace({ pinned: !note.pinned })}
          >
            <Pin size={16} />
          </button>
          <button
            type="button"
            aria-label="Delete note"
            data-tooltip="Delete note"
            className="grid size-8 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink"
            onClick={async () => {
              // The trash gets the newest text.
              await flush();
              onDelete();
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6">
        <label className="mb-2 -ml-1.5 flex max-w-full items-center gap-1.5 self-start rounded-md px-1.5 text-sm text-muted focus-within:text-ink hover:bg-hover hover:text-ink">
          <FolderIcon size={15} className="shrink-0" aria-hidden="true" />
          <select
            aria-label="Folder"
            value={note.folderId ?? ""}
            onChange={({ target: { value } }) =>
              value === NEW_FOLDER ? onNewFolder() : onPlace({ folderId: value || null })
            }
            className="min-w-0 bg-transparent py-1"
          >
            <option value="">No folder</option>
            {folders.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
            <option value={NEW_FOLDER}>New folder…</option>
          </select>
        </label>
        <input
          ref={titleInput}
          aria-label="Title"
          placeholder="Title"
          autoComplete="off"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            changed(editor, event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            editor.commands.focus("start");
          }}
          className="mb-3 w-full shrink-0 bg-transparent font-display text-2xl font-semibold outline-none select-text placeholder:text-muted"
        />
        <div className="relative flex flex-1 flex-col">
          <EditorContent editor={editor} className="flex flex-1 flex-col" />
          <TableControls editor={editor} />
        </div>
      </div>
    </div>
  );
}
