import { useState } from "react"
import { AlarmClockIcon, AlarmClockOffIcon, ListTodoIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"

import { PageHeader } from "@/components/page-header"
import { TaskDialog, type TaskDraft } from "@/components/tasks/task-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import type { TasksApi } from "@/hooks/use-tasks"
import {
  formatDays,
  formatMinute,
  formatRingsIn,
  isScheduledToday,
  nextRing,
  type Task,
} from "@/lib/tasks"

function announceNextRing(task: Task) {
  const at = nextRing(task)
  if (at) toast(formatRingsIn(at), { description: task.title })
}

export function TasksView({
  tasks,
  loading,
  error,
  today,
  create,
  update,
  setEnabled,
  setDone,
  remove,
}: TasksApi) {
  // `null` closed, `"new"` adding, else the task being edited.
  const [editing, setEditing] = useState<Task | "new" | null>(null)
  // Bumped on every open so the dialog's form starts fresh.
  const [dialogKey, setDialogKey] = useState(0)

  const now = new Date()
  const todays = tasks.filter((task) => isScheduledToday(task, now))
  const others = tasks.filter((task) => !isScheduledToday(task, now))
  const doneCount = todays.filter((task) => task.doneOn === today).length

  function open(target: Task | "new") {
    setDialogKey((k) => k + 1)
    setEditing(target)
  }

  async function save(draft: TaskDraft) {
    if (editing === "new") {
      const task = await create(draft)
      if (task) announceNextRing(task)
    } else if (editing) {
      // Saving an alarm switches it on, as on a phone.
      const next = { ...editing, ...draft, enabled: true }
      await update(editing.id, next)
      announceNextRing(next)
    }
    setEditing(null)
  }

  function toggle(task: Task, enabled: boolean) {
    void setEnabled(task.id, enabled)
    if (enabled) announceNextRing({ ...task, enabled })
  }

  return (
    <div className="flex flex-1 justify-center overflow-y-auto p-6">
      <div className="flex w-full max-w-xl flex-col gap-6">
        <PageHeader
          icon={ListTodoIcon}
          title="Daily tasks"
          description={
            todays.length === 0
              ? "Nothing scheduled for today"
              : doneCount === todays.length
                ? "Everything done for today 🎉"
                : `${doneCount} of ${todays.length} done today`
          }
        >
          <Button onClick={() => open("new")}>
            <PlusIcon data-icon="inline-start" />
            New task
          </Button>
        </PageHeader>

        {todays.length > 0 && (
          <Progress
            value={(doneCount / todays.length) * 100}
            aria-label="Done today"
            className="[&_[data-slot=progress-indicator]]:bg-success"
          />
        )}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : tasks.length === 0 ? (
          <Empty className="flex-none border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AlarmClockIcon />
              </EmptyMedia>
              <EmptyTitle>No daily tasks yet</EmptyTitle>
              <EmptyDescription>
                Add a task with a time and the days it repeats. An alarm will
                remind you, even when omnify is in the tray.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => open("new")}>
                <PlusIcon data-icon="inline-start" />
                New task
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <TaskSection
              title="Today"
              tasks={todays}
              today={today}
              onOpen={open}
              onToggle={toggle}
              onDone={(task, done) => void setDone(task.id, done)}
            />
            {others.length > 0 && (
              <TaskSection
                title="Other days"
                tasks={others}
                today={today}
                onOpen={open}
                onToggle={toggle}
              />
            )}
          </>
        )}
      </div>

      {editing !== null && (
        <TaskDialog
          key={dialogKey}
          open
          onOpenChange={(isOpen) => !isOpen && setEditing(null)}
          task={editing === "new" ? undefined : editing}
          onSave={(draft) => void save(draft)}
          onDelete={
            editing === "new"
              ? undefined
              : () => {
                  void remove(editing.id)
                  setEditing(null)
                  toast("Task deleted", { description: editing.title })
                }
          }
        />
      )}
    </div>
  )
}

function TaskSection({
  title,
  tasks,
  today,
  onOpen,
  onToggle,
  onDone,
}: {
  title: string
  tasks: Task[]
  today: string
  onOpen: (task: Task) => void
  onToggle: (task: Task, enabled: boolean) => void
  /** Only today's tasks can be checked off. */
  onDone?: (task: Task, done: boolean) => void
}) {
  if (tasks.length === 0) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
        <span className="font-medium tabular-nums">{tasks.length}</span>
      </h2>
      <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            done={task.doneOn === today}
            onOpen={() => onOpen(task)}
            onToggle={(enabled) => onToggle(task, enabled)}
            onDone={onDone && ((done) => onDone(task, done))}
          />
        ))}
      </ul>
    </section>
  )
}

function TaskRow({
  task,
  done,
  onOpen,
  onToggle,
  onDone,
}: {
  task: Task
  done: boolean
  onOpen: () => void
  onToggle: (enabled: boolean) => void
  onDone?: (done: boolean) => void
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-muted/40",
        !task.enabled && "bg-muted/20",
      )}
    >
      {onDone && (
        <Checkbox
          aria-label={done ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
          checked={done}
          onCheckedChange={(checked) => onDone(checked === true)}
          className="size-5 rounded-full data-checked:border-success data-checked:bg-success"
        />
      )}
      {!onDone && <span aria-hidden className="size-5 flex-none" />}
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-4 text-left outline-none focus-visible:underline"
      >
        <span
          className={cn(
            "w-28 flex-none text-2xl font-semibold tracking-tight tabular-nums",
            !task.enabled && "text-muted-foreground/70",
            done && "text-muted-foreground",
          )}
        >
          {formatMinute(task.minute)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            "w-full truncate text-sm font-medium",
            done && "text-muted-foreground line-through",
            !task.enabled && "text-muted-foreground",
          )}
        >
          {task.title}
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {task.enabled ? (
            <AlarmClockIcon className="size-3" />
          ) : (
            <AlarmClockOffIcon className="size-3" />
          )}
          {formatDays(task.days)}
          {done && task.enabled && " · skipped today"}
        </span>
        </span>
      </button>
      <Switch
        aria-label={task.enabled ? "Turn alarm off" : "Turn alarm on"}
        checked={task.enabled}
        onCheckedChange={onToggle}
      />
    </li>
  )
}
