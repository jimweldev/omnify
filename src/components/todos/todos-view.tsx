import { useRef, useState } from "react"
import {
  KeyboardSensor,
  PointerActivationConstraints,
  PointerSensor,
} from "@dnd-kit/dom"
import { move } from "@dnd-kit/helpers"
import { DragDropProvider, useDroppable } from "@dnd-kit/react"
import { useSortable } from "@dnd-kit/react/sortable"
import {
  CalendarIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  ListChecksIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"

import { PageHeader } from "@/components/page-header"
import { DueDatePicker } from "@/components/todos/due-date-picker"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { boardOf, useTodos } from "@/hooks/use-todos"
import { todayKey } from "@/lib/tasks"
import {
  dueState,
  formatDue,
  STATUS_LABELS,
  STATUSES,
  type Board,
  type Todo,
  type TodoStatus,
} from "@/lib/todos"

/** Drag from anywhere on a card except its controls (marked data-no-drag). */
const SENSORS = [
  PointerSensor.configure({
    preventActivation: (event) =>
      event.target instanceof Element &&
      event.target.closest("[data-no-drag]") !== null,
    activationConstraints: [new PointerActivationConstraints.Distance({ value: 5 })],
  }),
  KeyboardSensor,
]

/** CollisionPriority.Low: a card under the pointer wins over its column. */
const COLUMN_COLLISION_PRIORITY = 1

const STATUS_STYLE: Record<
  TodoStatus,
  { icon: LucideIcon; color: string; accent: string; empty: string }
> = {
  todo: {
    icon: CircleDashedIcon,
    color: "text-muted-foreground",
    accent: "before:bg-muted-foreground/40",
    empty: "Nothing to do. Add a todo above.",
  },
  in_progress: {
    icon: CircleDotIcon,
    color: "text-primary",
    accent: "before:bg-primary",
    empty: "Drag a card here when you start it.",
  },
  done: {
    icon: CircleCheckIcon,
    color: "text-success",
    accent: "before:bg-success",
    empty: "Finished cards land here.",
  },
}

export function TodosView() {
  const { todos, loading, error, add, edit, setStatus, remove, clearDone, moveTodos } =
    useTodos()
  // While dragging, the board as dnd-kit moves cards between columns; null otherwise.
  const [dragBoard, setDragBoard] = useState<Board | null>(null)
  const dragBoardRef = useRef<Board | null>(null)
  const board = dragBoard ?? boardOf(todos)
  const byId = new Map(todos.map((t) => [t.id, t]))
  const today = todayKey()

  function updateDragBoard(next: Board | null) {
    dragBoardRef.current = next
    setDragBoard(next)
  }

  const open = board.todo.length + board.in_progress.length
  const total = open + board.done.length
  const overdue = todos.filter(
    (t) => t.status !== "done" && t.dueOn && dueState(t.dueOn, today) === "overdue",
  ).length

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-6 md:overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <PageHeader
            icon={ListChecksIcon}
            title="Todos"
            description={
              <>
                {total === 0
                  ? "Nothing yet"
                  : open === 0
                    ? "All clear 🎉"
                    : `${board.done.length} of ${total} done`}
                {overdue > 0 && (
                  <span className="text-destructive"> · {overdue} overdue</span>
                )}
              </>
            }
          />
          {total > 0 && (
            <Progress
              value={(board.done.length / total) * 100}
              aria-label="Todos done"
              className="hidden w-32 sm:flex [&_[data-slot=progress-indicator]]:bg-success"
            />
          )}
        </div>
        <AddTodo onAdd={add} />
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : (
        <DragDropProvider
          sensors={SENSORS}
          onDragStart={() => updateDragBoard(boardOf(todos))}
          onDragOver={(event) => {
            const current = dragBoardRef.current
            if (current) updateDragBoard(move(current, event))
          }}
          onDragEnd={(event) => {
            const current = dragBoardRef.current
            updateDragBoard(null)
            // Cancelled (e.g. Escape): dropping the drag board restores the saved one.
            if (event.canceled || !current) return
            void moveTodos(current)
          }}
        >
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-3">
            {STATUSES.map((status) => (
              <Column
                key={status}
                status={status}
                count={board[status].length}
                onClear={status === "done" ? () => void clearDone() : undefined}
              >
                {board[status].map((id, index) => {
                  const todo = byId.get(id)
                  if (!todo) return null
                  return (
                    <TodoCard
                      key={id}
                      todo={todo}
                      index={index}
                      column={status}
                      today={today}
                      onDone={(done) => void setStatus(id, done ? "done" : "todo")}
                      onEdit={(input) => void edit(id, input)}
                      onDelete={() => void remove(id)}
                    />
                  )
                })}
              </Column>
            ))}
          </div>
        </DragDropProvider>
      )}
    </div>
  )
}

function Column({
  status,
  count,
  onClear,
  children,
}: {
  status: TodoStatus
  count: number
  onClear?: () => void
  children: React.ReactNode
}) {
  const { ref, isDropTarget } = useDroppable({
    id: status,
    type: "column",
    accept: "item",
    collisionPriority: COLUMN_COLLISION_PRIORITY,
  })

  const style = STATUS_STYLE[status]
  const Icon = style.icon

  return (
    <section
      ref={ref}
      aria-label={STATUS_LABELS[status]}
      className={cn(
        "relative flex min-h-48 flex-col overflow-hidden rounded-xl border bg-muted/60 transition-[background-color,box-shadow] md:min-h-0",
        "before:absolute before:inset-x-0 before:top-0 before:h-0.5",
        style.accent,
        isDropTarget && "bg-muted/80 ring-2 ring-ring/25",
      )}
    >
      <header className="flex h-11 flex-none items-center gap-2 px-3 pt-0.5">
        <Icon className={cn("size-4", style.color)} />
        <h2 className="text-sm font-semibold">{STATUS_LABELS[status]}</h2>
        <span className="rounded-full bg-background px-1.5 py-px text-xs font-medium text-muted-foreground tabular-nums ring-1 ring-border">
          {count}
        </span>
        {onClear && count > 0 && (
          <Button
            variant="ghost"
            size="xs"
            className="ml-auto text-muted-foreground hover:text-destructive"
            onClick={onClear}
          >
            <Trash2Icon data-icon="inline-start" />
            Clear
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-2">
        <ul className="flex flex-col gap-2">{children}</ul>
        {count === 0 && (
          <div
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center text-xs text-muted-foreground transition-colors",
              isDropTarget && "border-ring/50 bg-background/60 text-foreground",
            )}
          >
            <Icon className={cn("size-5 opacity-60", style.color)} />
            {isDropTarget ? "Drop to move here" : style.empty}
          </div>
        )}
      </div>
    </section>
  )
}

function AddTodo({ onAdd }: { onAdd: (title: string, dueOn: string | null) => Promise<void> }) {
  const [title, setTitle] = useState("")
  const [dueOn, setDueOn] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    setTitle("")
    setDueOn(null)
    await onAdd(trimmed, dueOn)
    inputRef.current?.focus()
  }

  return (
    <form onSubmit={submit} className="w-full max-w-md">
      <InputGroup className="h-10">
        <InputGroupAddon>
          <PlusIcon />
        </InputGroupAddon>
        <InputGroupInput
          ref={inputRef}
          aria-label="New todo"
          placeholder="Add a todo…"
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
        <InputGroupAddon align="inline-end">
          <DueDatePicker
            value={dueOn}
            onChange={setDueOn}
            trigger={
              <InputGroupButton
                size={dueOn ? "xs" : "icon-xs"}
                aria-label="Set due date"
                className={cn(dueOn && "text-primary")}
              >
                <CalendarIcon />
                {dueOn && formatDue(dueOn)}
              </InputGroupButton>
            }
          />
          <InputGroupButton type="submit" variant="default" disabled={!title.trim()}>
            Add
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}

function TodoCard({
  todo,
  index,
  column,
  today,
  onDone,
  onEdit,
  onDelete,
}: {
  todo: Todo
  index: number
  column: TodoStatus
  today: string
  onDone: (done: boolean) => void
  onEdit: (input: Pick<Todo, "title" | "dueOn">) => void
  onDelete: () => void
}) {
  const { ref, isDragging } = useSortable({
    id: todo.id,
    index,
    group: column,
    type: "item",
    accept: "item",
  })
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(todo.title)
  const done = column === "done"
  const state = todo.dueOn ? dueState(todo.dueOn, today) : null

  function startEditing() {
    setDraft(todo.title)
    setEditing(true)
  }

  function commit() {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== todo.title) onEdit({ title: trimmed, dueOn: todo.dueOn })
    setEditing(false)
  }

  return (
    <li
      ref={ref}
      className={cn(
        "group/todo relative flex items-start gap-2.5 rounded-lg border bg-card p-3 shadow-xs transition-[box-shadow,border-color,opacity]",
        "hover:border-foreground/15 hover:shadow-sm",
        !editing && "cursor-grab active:cursor-grabbing",
        done && "bg-card/60",
        isDragging && "z-10 border-ring/40 shadow-lg ring-2 ring-ring/20",
      )}
    >
      <Checkbox
        data-no-drag
        aria-label={done ? `Mark "${todo.title}" not done` : `Mark "${todo.title}" done`}
        checked={done}
        onCheckedChange={(checked) => onDone(checked === true)}
        className={cn("mt-px size-4.5 rounded-full", done && "data-checked:border-success data-checked:bg-success")}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {editing ? (
          <input
            data-no-drag
            autoFocus
            aria-label="Edit todo"
            value={draft}
            maxLength={200}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit()
              if (event.key === "Escape") setEditing(false)
            }}
            className="w-full rounded-sm bg-transparent text-sm outline-none ring-1 ring-ring/40 ring-offset-2 ring-offset-background"
          />
        ) : (
          <span
            onDoubleClick={startEditing}
            title="Double-click to edit"
            className={cn(
              "text-sm leading-5 break-words select-none",
              done && "text-muted-foreground line-through decoration-muted-foreground/50",
            )}
          >
            {todo.title}
          </span>
        )}
        {todo.dueOn && (
          <span
            className={cn(
              "flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium",
              done
                ? "bg-muted text-muted-foreground"
                : state === "overdue"
                  ? "bg-destructive/10 text-destructive"
                  : state === "today"
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground",
            )}
          >
            <CalendarIcon className="size-3" />
            {formatDue(todo.dueOn)}
            {!done && state === "overdue" && " · overdue"}
          </span>
        )}
      </div>

      <div
        data-no-drag
        className="absolute top-2 right-2 flex items-center rounded-md bg-card opacity-0 shadow-xs ring-1 ring-border transition-opacity group-hover/todo:opacity-100 focus-within:opacity-100 has-[[data-popup-open]]:opacity-100"
      >
        {!done && (
          <DueDatePicker
            value={todo.dueOn}
            onChange={(dueOn) => onEdit({ title: todo.title, dueOn })}
            trigger={
              <Button variant="ghost" size="icon-xs" aria-label="Set due date">
                <CalendarIcon />
              </Button>
            }
          />
        )}
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Delete todo"
          className="hover:text-destructive"
          onClick={onDelete}
        >
          <XIcon />
        </Button>
      </div>
    </li>
  )
}
