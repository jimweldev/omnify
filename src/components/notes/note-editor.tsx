import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react"
import { CheckIcon, PinIcon, SaveIcon, Trash2Icon } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select"
import {
  RichTextEditor,
  type RichTextEditorPreset,
} from "@/components/ui/rich-text-editor"
import { Spinner } from "@/components/ui/spinner"
import { formatEdited } from "@/lib/format"
import { getNote, updateNote, type Note, type NotePatch } from "@/lib/notes"
import type { Section } from "@/lib/sections"

const PRESETS_KEY = "notes:editor-presets"

type SaveState = "saved" | "unsaved" | "saving" | "error"

/** Lets the notes screen save the open note before moving away from it. */
export interface NoteEditorHandle {
  /** Saves pending changes. Resolves true if saved (or nothing to save). */
  save: () => Promise<boolean>
}

interface NoteEditorProps {
  noteId: number
  sections: Section[]
  onSaved: (id: number, patch: NotePatch, updatedAt: number) => void
  onDelete: (id: number) => void
  /** Called when the note gains or loses unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void
  /** Pinned state from the list, when the note is in it. */
  pinned?: boolean
  /** Pins or unpins right away (not tied to Save). */
  onPinChange?: (pinned: boolean) => void
  ref?: React.Ref<NoteEditorHandle>
}

/**
 * Title, section and rich-text body of one note. Changes are saved to SQLite
 * only with the Save button or Ctrl+S.
 */
export function NoteEditor({
  noteId,
  sections,
  onSaved,
  onDelete,
  onDirtyChange,
  pinned: pinnedProp,
  onPinChange,
  ref,
}: NoteEditorProps) {
  const [note, setNote] = useState<Note | null>(null)
  const [title, setTitle] = useState("")
  const [sectionId, setSectionId] = useState<number | null>(null)
  const [pinnedLocal, setPinnedLocal] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [saveState, setSaveState] = useState<SaveState>("saved")
  const [loadError, setLoadError] = useState<string | null>(null)

  // What's in the database, so edits that change nothing aren't saved.
  const saved = useRef<Required<NotePatch>>({
    title: "",
    content: "",
    sectionId: null,
  })

  // Load the note.
  useEffect(() => {
    let cancelled = false
    setNote(null)
    setLoadError(null)
    getNote(noteId)
      .then((loaded) => {
        if (cancelled) return
        if (!loaded) return setLoadError("This note no longer exists.")
        saved.current = {
          title: loaded.title,
          content: loaded.content,
          sectionId: loaded.sectionId,
        }
        setNote(loaded)
        setTitle(loaded.title)
        setSectionId(loaded.sectionId)
        setPinnedLocal(loaded.pinned)
        setUpdatedAt(loaded.updatedAt)
      })
      .catch((e) => !cancelled && setLoadError(String(e)))
    return () => {
      cancelled = true
    }
  }, [noteId])

  // Edits waiting for Save, merged together.
  const pending = useRef<NotePatch>({})
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved
  const onDirtyChangeRef = useRef(onDirtyChange)
  onDirtyChangeRef.current = onDirtyChange

  const hasPending = () => Object.keys(pending.current).length > 0

  const save = useCallback(async (): Promise<boolean> => {
    const patch = pending.current
    if (Object.keys(patch).length === 0) return true
    pending.current = {}
    setSaveState("saving")
    try {
      const at = await updateNote(noteId, patch)
      saved.current = { ...saved.current, ...patch }
      setUpdatedAt(at)
      // More edits may have come in while saving.
      setSaveState(hasPending() ? "unsaved" : "saved")
      onSavedRef.current(noteId, patch, at)
      return true
    } catch {
      // Keep the edits so Save can try again.
      pending.current = { ...patch, ...pending.current }
      setSaveState("error")
      return false
    }
  }, [noteId])

  useImperativeHandle(ref, () => ({ save }), [save])

  /** Records an edit. Nothing is written until Save. */
  const edit = useCallback((patch: NotePatch) => {
    const next: NotePatch = { ...pending.current, ...patch }
    // The editor reports an empty doc as "<p></p>"; that's no change.
    if (next.title === saved.current.title) delete next.title
    if (
      next.content !== undefined &&
      normalizeHtml(next.content) === normalizeHtml(saved.current.content)
    )
      delete next.content
    if (next.sectionId === saved.current.sectionId) delete next.sectionId
    pending.current = next
    setSaveState((state) =>
      state === "saving" ? state : hasPending() ? "unsaved" : "saved",
    )
  }, [])

  // Tell the notes screen whether there's anything unsaved.
  const dirty = saveState === "unsaved" || saveState === "error"
  useEffect(() => {
    onDirtyChangeRef.current?.(dirty)
  }, [dirty])
  useEffect(() => () => onDirtyChangeRef.current?.(false), [])

  // Ctrl+S (Cmd+S on macOS) saves.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault()
        void save()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [save])

  if (loadError) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        {loadError}
      </div>
    )
  }

  if (!note) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    )
  }

  const isSaved = saveState === "saved"
  const pinned = pinnedProp ?? pinnedLocal

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 pt-5 pb-4">
      <div className="flex items-start gap-2">
        <input
          // A brand-new note: start typing the title.
          autoFocus={!note.title && !note.content}
          value={title}
          onChange={(event) => {
            setTitle(event.currentTarget.value)
            edit({ title: event.currentTarget.value })
          }}
          placeholder="Untitled"
          aria-label="Note title"
          className="min-w-0 flex-1 bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground/60"
        />
        <Button
          variant={isSaved ? "ghost" : "default"}
          size="sm"
          onClick={() => void save()}
          disabled={isSaved || saveState === "saving"}
          aria-label="Save note (Ctrl+S)"
        >
          {saveState === "saving" ? (
            <Spinner data-icon="inline-start" />
          ) : isSaved ? (
            <CheckIcon data-icon="inline-start" />
          ) : (
            <SaveIcon data-icon="inline-start" />
          )}
          {isSaved ? "Saved" : "Save"}
          {!isSaved && (
            <Kbd className="ml-1 bg-primary-foreground/20 text-primary-foreground">
              Ctrl S
            </Kbd>
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={pinned ? "Unpin note" : "Pin note to top"}
          aria-pressed={pinned}
          onClick={() => {
            setPinnedLocal(!pinned)
            onPinChange?.(!pinned)
          }}
          className={pinned ? "text-foreground" : "text-muted-foreground"}
        >
          <PinIcon className={pinned ? "fill-current" : undefined} />
        </Button>
        <DeleteNoteButton
          title={title}
          onConfirm={() => {
            pending.current = {}
            onDelete(noteId)
          }}
        />
      </div>

      <div className="-mt-1 flex items-center gap-3 text-xs text-muted-foreground">
        <NativeSelect
          size="sm"
          aria-label="Section"
          value={sectionId === null ? "" : String(sectionId)}
          onChange={(event) => {
            const value = event.currentTarget.value
            const next = value === "" ? null : Number(value)
            setSectionId(next)
            edit({ sectionId: next })
          }}
        >
          <NativeSelectOption value="">No section</NativeSelectOption>
          {sections.map((section) => (
            <NativeSelectOption key={section.id} value={section.id}>
              {section.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <span>
          {saveState === "saving"
            ? "Saving…"
            : saveState === "unsaved"
              ? "Unsaved changes"
              : saveState === "error"
                ? "Couldn't save. Press Save to try again."
                : updatedAt !== null && `Edited ${formatEdited(updatedAt)}`}
        </span>
      </div>

      <RichTextEditor
        key={note.id}
        defaultValue={note.content}
        onChange={(html) => edit({ content: html })}
        placeholder="Start writing…"
        variant="default"
        bubbleMenu
        defaultPresets={loadPresets()}
        onPresetsChange={savePresets}
        aria-label="Note body"
        className="min-h-0 flex-1 [&>div:has(>.ProseMirror)]:flex [&>div:has(>.ProseMirror)]:min-h-0 [&>div:has(>.ProseMirror)]:flex-1 [&>div:has(>.ProseMirror)]:flex-col [&>div:has(>.ProseMirror)]:overflow-y-auto [&_.ProseMirror]:flex-1"
      />
    </div>
  )
}

function DeleteNoteButton({
  title,
  onConfirm,
}: {
  title: string
  onConfirm: () => void
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label="Delete note" />
        }
      >
        <Trash2Icon />
      </AlertDialogTrigger>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this note?</AlertDialogTitle>
          <AlertDialogDescription>
            “{title.trim() || "Untitled"}” will be deleted for good. This can't
            be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function normalizeHtml(html: string): string {
  return html === "<p></p>" ? "" : html
}

/** The editor's formatting presets, kept between runs. */
function loadPresets(): RichTextEditorPreset[] | undefined {
  try {
    const saved = localStorage.getItem(PRESETS_KEY)
    return saved ? (JSON.parse(saved) as RichTextEditorPreset[]) : undefined
  } catch {
    return undefined
  }
}

function savePresets(presets: RichTextEditorPreset[]) {
  localStorage.setItem(PRESETS_KEY, JSON.stringify(presets))
}
