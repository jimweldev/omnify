import { useCallback, useEffect, useRef, useState } from "react"
import { NotebookPenIcon, PinIcon, PlusIcon, SearchIcon } from "lucide-react"
import { cn } from "cn"

import {
  NoteEditor,
  type NoteEditorHandle,
} from "@/components/notes/note-editor"
import { SectionsNav } from "@/components/notes/sections-nav"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { matches, useNotes } from "@/hooks/use-notes"
import { formatEdited } from "@/lib/format"
import type { NoteSummary, SectionFilter } from "@/lib/notes"

/** `active`: whether the Notes tab is showing (it stays mounted when hidden). */
export function NotesView({ active = true }: { active?: boolean }) {
  const {
    notes,
    sections,
    totalCount,
    unsectionedCount,
    search,
    setSearch,
    filter,
    setFilter,
    selectedId,
    select,
    create,
    remove,
    onSaved,
    addSection,
    editSection,
    moveSections,
    removeSection,
    pinNote,
    loading,
    error,
  } = useNotes()

  const filterLabel =
    filter === "all"
      ? "All notes"
      : filter === "none"
        ? "No section"
        : (sections.find((s) => s.id === filter)?.name ?? "Section")

  // Unsaved changes in the open note. Anything that would close it asks first.
  const editorRef = useRef<NoteEditorHandle>(null)
  const [dirty, setDirty] = useState(false)
  const [blocked, setBlocked] = useState<(() => void) | null>(null)
  const [savingBeforeLeave, setSavingBeforeLeave] = useState(false)

  const guard = useCallback(
    (action: () => void) => {
      if (dirty) setBlocked(() => action)
      else action()
    },
    [dirty],
  )

  const openNote = (id: number) => id !== selectedId && guard(() => select(id))
  const newNote = useCallback(() => guard(() => void create()), [guard, create])
  const changeFilter = (next: SectionFilter) => {
    // Only ask if the open note would drop out of the list being shown.
    const open = notes.find((n) => n.id === selectedId)
    if (open && matches(next, open.sectionId)) setFilter(next)
    else guard(() => setFilter(next))
  }

  async function saveAndContinue() {
    setSavingBeforeLeave(true)
    const ok = (await editorRef.current?.save()) ?? true
    setSavingBeforeLeave(false)
    if (!ok) return setBlocked(null) // The editor shows the error.
    const action = blocked
    setBlocked(null)
    action?.()
  }

  function discardAndContinue() {
    const action = blocked
    setBlocked(null)
    setDirty(false)
    action?.()
  }

  // Ctrl+N (Cmd+N on macOS) starts a new note.
  useEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n") {
        event.preventDefault()
        newNote()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [newNote, active])

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="flex w-72 shrink-0 flex-col border-r">
        <div className="flex items-center gap-2 p-3">
          <InputGroup className="flex-1">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder="Search notes"
              aria-label="Search notes"
            />
          </InputGroup>
          <Button size="icon" aria-label="New note (Ctrl+N)" onClick={newNote}>
            <PlusIcon />
          </Button>
        </div>

        <div className="max-h-[40%] shrink-0 overflow-y-auto border-b pb-2">
          <SectionsNav
            sections={sections}
            totalCount={totalCount}
            unsectionedCount={unsectionedCount}
            filter={filter}
            onFilterChange={changeFilter}
            // With unsaved changes, add the section without switching to it.
            onAdd={(name) => addSection(name, { open: !dirty })}
            onRename={editSection}
            onReorder={moveSections}
            onDelete={removeSection}
          />
        </div>

        <h2 className="truncate px-4 pt-3 pb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {filterLabel}
        </h2>
        <ScrollArea className="min-h-0 flex-1">
          {loading ? (
            <div className="flex justify-center p-6">
              <Spinner />
            </div>
          ) : notes.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              {search
                ? "No notes match your search."
                : filter === "all"
                  ? "No notes yet."
                  : "No notes here yet."}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5 px-2 pb-2">
              {notes.map((note) => (
                <li key={note.id}>
                  <NoteListItem
                    note={note}
                    selected={note.id === selectedId}
                    onSelect={() => openNote(note.id)}
                    onPinChange={(pinned) => pinNote(note.id, pinned)}
                  />
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        {error && (
          <p className="border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        {selectedId !== null ? (
          <NoteEditor
            key={selectedId}
            noteId={selectedId}
            sections={sections}
            onSaved={onSaved}
            onDelete={remove}
            onDirtyChange={setDirty}
            pinned={notes.find((n) => n.id === selectedId)?.pinned}
            onPinChange={(pinned) => pinNote(selectedId, pinned)}
            ref={editorRef}
          />
        ) : (
          !loading && (
            <Empty className="flex-1">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <NotebookPenIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {notes.length === 0 && !search ? "No notes yet" : "No note open"}
                </EmptyTitle>
                <EmptyDescription>
                  {notes.length === 0 && !search
                    ? "Write your first note, then save it with Ctrl+S."
                    : "Pick a note from the list, or start a new one."}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={newNote}>
                  <PlusIcon data-icon="inline-start" />
                  New note
                  <Kbd className="ml-1">Ctrl N</Kbd>
                </Button>
              </EmptyContent>
            </Empty>
          )
        )}
      </section>

      <AlertDialog
        open={blocked !== null}
        onOpenChange={(open) => !open && !savingBeforeLeave && setBlocked(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save changes to this note?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes. If you don't save, they'll be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={savingBeforeLeave}>Cancel</AlertDialogCancel>
            <Button
              variant="outline"
              onClick={discardAndContinue}
              disabled={savingBeforeLeave}
            >
              Don't save
            </Button>
            <Button onClick={saveAndContinue} disabled={savingBeforeLeave}>
              {savingBeforeLeave && <Spinner data-icon="inline-start" />}
              Save
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function NoteListItem({
  note,
  selected,
  onSelect,
  onPinChange,
}: {
  note: NoteSummary
  selected: boolean
  onSelect: () => void
  onPinChange: (pinned: boolean) => void
}) {
  const title = note.title.trim() || note.preview.trim() || "Untitled"
  const preview = note.title.trim() ? note.preview : ""

  return (
    <div className="group/note relative">
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected || undefined}
        className={cn(
          "flex w-full flex-col gap-0.5 rounded-lg py-2 pr-9 pl-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          selected && "bg-card shadow-xs ring-1 ring-border hover:bg-card",
        )}
      >
        <span className="truncate text-sm font-medium">{title}</span>
        <span className="flex gap-2 text-xs text-muted-foreground">
          <span className="shrink-0">{formatEdited(note.updatedAt)}</span>
          {preview && <span className="truncate">{preview}</span>}
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={note.pinned ? "Unpin note" : "Pin note to top"}
        aria-pressed={note.pinned}
        onClick={() => onPinChange(!note.pinned)}
        className={cn(
          "absolute top-2 right-2 text-muted-foreground",
          note.pinned
            ? "text-foreground"
            : "opacity-0 group-hover/note:opacity-100 focus-visible:opacity-100",
        )}
      >
        <PinIcon className={note.pinned ? "fill-current" : undefined} />
      </Button>
    </div>
  )
}
