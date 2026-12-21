import { useState } from "react"
import {
  KeyboardSensor,
  PointerActivationConstraints,
  PointerSensor,
} from "@dnd-kit/dom"
import { DragDropProvider } from "@dnd-kit/react"
import { isSortable, useSortable } from "@dnd-kit/react/sortable"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  FolderIcon,
  GripVerticalIcon,
  InboxIcon,
  MoreHorizontalIcon,
  NotebookIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { cn } from "cn"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { SectionFilter } from "@/lib/notes"
import type { Section } from "@/lib/sections"

/**
 * dnd-kit won't start a drag from a button inside the item by default, and the
 * section name is a button. Allow it everywhere but the menu (marked
 * data-no-drag), after a 5px move so a plain click still selects.
 */
const SENSORS = [
  PointerSensor.configure({
    preventActivation: (event) =>
      event.target instanceof Element &&
      event.target.closest("[data-no-drag]") !== null,
    activationConstraints: [
      new PointerActivationConstraints.Distance({ value: 5 }),
    ],
  }),
  KeyboardSensor,
]

interface SectionsNavProps {
  sections: Section[]
  totalCount: number
  unsectionedCount: number
  filter: SectionFilter
  onFilterChange: (filter: SectionFilter) => void
  onAdd: (name: string) => void
  onRename: (id: number, name: string) => void
  /** New order of section ids, first to last. */
  onReorder: (ids: number[]) => void
  onDelete: (id: number) => void
}

/**
 * "All notes", "No section" and the user's sections. Sections can be added,
 * renamed, deleted, and reordered by dragging the handle (or from the menu).
 */
export function SectionsNav({
  sections,
  totalCount,
  unsectionedCount,
  filter,
  onFilterChange,
  onAdd,
  onRename,
  onReorder,
  onDelete,
}: SectionsNavProps) {
  const [adding, setAdding] = useState(false)
  const [renamingId, setRenamingId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<Section | null>(null)

  const ids = sections.map((s) => s.id)

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= ids.length) return
    const next = [...ids]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onReorder(next)
  }

  return (
    <nav aria-label="Sections" className="flex flex-col gap-0.5 px-2">
      <div className="flex items-center justify-between px-2 pb-1">
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Sections
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="New section"
          onClick={() => setAdding(true)}
        >
          <PlusIcon />
        </Button>
      </div>

      <SectionRow
        icon={<NotebookIcon />}
        label="All notes"
        count={totalCount}
        active={filter === "all"}
        onSelect={() => onFilterChange("all")}
      />
      <SectionRow
        icon={<InboxIcon />}
        label="No section"
        count={unsectionedCount}
        active={filter === "none"}
        onSelect={() => onFilterChange("none")}
      />

      {/* Drag any section row (a small move starts the drag, so clicks still
          select). The list shows the new order while dragging; it's saved on drop. */}
      <DragDropProvider
        sensors={SENSORS}
        onDragEnd={(event) => {
          if (event.canceled) return
          const { source } = event.operation
          if (isSortable(source)) move(source.initialIndex, source.index)
        }}
      >
          <div className="flex flex-col gap-0.5">
            {sections.map((section, index) =>
              renamingId === section.id ? (
                <SectionNameInput
                  key={section.id}
                  initial={section.name}
                  onSubmit={(name) => {
                    setRenamingId(null)
                    if (name !== section.name) onRename(section.id, name)
                  }}
                  onCancel={() => setRenamingId(null)}
                />
              ) : (
                <SortableSectionRow
                  key={section.id}
                  section={section}
                  index={index}
                  active={filter === section.id}
                  onSelect={() => onFilterChange(section.id)}
                  menu={
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`${section.name} options`}
                            data-no-drag
                            className="opacity-0 group-hover/section:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
                          />
                        }
                      >
                        <MoreHorizontalIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          disabled={index === 0}
                          onClick={() => move(index, index - 1)}
                        >
                          <ArrowUpIcon />
                          Move up
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={index === sections.length - 1}
                          onClick={() => move(index, index + 1)}
                        >
                          <ArrowDownIcon />
                          Move down
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => setRenamingId(section.id)}
                        >
                          <PencilIcon />
                          Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => setDeleting(section)}
                        >
                          <Trash2Icon />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  }
                />
              ),
            )}
          </div>
      </DragDropProvider>

      {adding && (
        <SectionNameInput
          initial=""
          onSubmit={(name) => {
            setAdding(false)
            onAdd(name)
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Only the section is deleted. Its{" "}
              {deleting?.noteCount === 1
                ? "note is"
                : `${deleting?.noteCount ?? 0} notes are`}{" "}
              kept and moved to No section.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) onDelete(deleting.id)
                setDeleting(null)
              }}
            >
              Delete section
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </nav>
  )
}

/** A user section. The whole row is draggable; a grip shows on hover as a hint. */
function SortableSectionRow({
  section,
  index,
  active,
  onSelect,
  menu,
}: {
  section: Section
  index: number
  active: boolean
  onSelect: () => void
  menu: React.ReactNode
}) {
  const { ref, isDragging } = useSortable({ id: section.id, index })

  return (
    <SectionRow
      ref={ref}
      dragging={isDragging}
      icon={
        <span className="relative flex size-4 shrink-0 items-center justify-center">
          <FolderIcon className="group-hover/section:opacity-0" />
          <GripVerticalIcon className="absolute inset-0 opacity-0 group-hover/section:opacity-100" />
        </span>
      }
      label={section.name}
      count={section.noteCount}
      active={active}
      onSelect={onSelect}
      menu={menu}
    />
  )
}

function SectionRow({
  icon,
  label,
  count,
  active,
  onSelect,
  menu,
  dragging = false,
  ref,
}: {
  icon: React.ReactNode
  label: string
  count: number
  active: boolean
  onSelect: () => void
  menu?: React.ReactNode
  dragging?: boolean
  ref?: (element: Element | null) => void
}) {
  return (
    <div
      ref={ref}
      className={cn(
        "group/section relative flex items-center rounded-lg transition-colors hover:bg-muted",
        ref && "cursor-grab active:cursor-grabbing",
        active && "bg-card shadow-xs ring-1 ring-border hover:bg-card",
        dragging && "z-10 bg-muted shadow-md ring-1 ring-foreground/10",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-current={active || undefined}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
          active && "font-medium",
        )}
      >
        {icon}
        <span className="truncate">{label}</span>
      </button>
      {menu}
      <span className="w-7 shrink-0 pr-2 text-right text-xs text-muted-foreground tabular-nums">
        {count}
      </span>
    </div>
  )
}

/** Inline name field: Enter saves, Escape or leaving an empty field cancels. */
function SectionNameInput({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: string
  onSubmit: (name: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial)

  function submit() {
    const trimmed = name.trim()
    if (trimmed) onSubmit(trimmed)
    else onCancel()
  }

  return (
    <div className="flex items-center gap-2 rounded-md bg-muted px-2 py-1">
      <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
      <input
        autoFocus
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key === "Enter") submit()
          if (event.key === "Escape") onCancel()
        }}
        onBlur={submit}
        placeholder="Section name"
        aria-label="Section name"
        maxLength={60}
        className="h-6 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </div>
  )
}
