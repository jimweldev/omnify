import { useCallback, useEffect, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Trash2 } from "lucide-react";
import type { Note, NoteDraft } from "../lib/notes";
import { iconButtonClass } from "./buttons";
import NoteToolbar from "./NoteToolbar";

const SAVE_DELAY = 500;

const EXTENSIONS = [StarterKit.configure({ link: { openOnClick: false } })];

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
  /** Resolves to false if the draft couldn't be saved. */
  onSave: (draft: NoteDraft) => Promise<boolean>;
  onDelete: () => void;
}

/** Saves shortly after typing stops. Give it the note's id as `key`. */
export default function NoteEditor({ note, onSave, onDelete }: Props) {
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
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-2">
        <NoteToolbar editor={editor} />
        <button
          type="button"
          aria-label="Delete note"
          data-tooltip="Delete note"
          className={`${iconButtonClass} size-8 shrink-0`}
          onClick={onDelete}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6">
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
        <EditorContent editor={editor} className="flex flex-1 flex-col" />
      </div>
    </div>
  );
}
