import { useState } from "react"
import { Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  DAY_LABELS,
  DAY_LETTERS,
  EVERY_DAY,
  formatDays,
  inputToMinute,
  minuteToInput,
  ONCE,
  WEEKDAYS,
  type Task,
} from "@/lib/tasks"

export interface TaskDraft {
  title: string
  minute: number
  days: number
}

/** Monday first, like most calendars. */
const WEEK = [1, 2, 3, 4, 5, 6, 0]

/** The next whole hour, as a sensible default for a new alarm. */
function defaultMinute(): number {
  const now = new Date()
  return ((now.getHours() + 1) % 24) * 60
}

/**
 * Add or edit a task's alarm: a time, a label and the days it repeats on,
 * like setting an alarm on a phone. Mount with a `key` so it resets.
 */
export function TaskDialog({
  open,
  onOpenChange,
  task,
  onSave,
  onDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The task being edited; omit to add a new one. */
  task?: Task
  onSave: (draft: TaskDraft) => void
  onDelete?: () => void
}) {
  const [title, setTitle] = useState(task?.title ?? "")
  const [time, setTime] = useState(minuteToInput(task?.minute ?? defaultMinute()))
  const [days, setDays] = useState(task?.days ?? EVERY_DAY)
  const minute = inputToMinute(time)
  const canSave = title.trim() !== "" && minute !== null

  const selected = WEEK.filter((day) => days & (1 << day)).map(String)

  function save(event: React.FormEvent) {
    event.preventDefault()
    if (!canSave || minute === null) return
    onSave({ title: title.trim(), minute, days })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>{task ? "Edit task" : "New daily task"}</DialogTitle>
            <DialogDescription>
              An alarm reminds you at this time on the days you pick.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="task-time">Time</FieldLabel>
              <Input
                id="task-time"
                type="time"
                required
                value={time}
                onChange={(event) => setTime(event.currentTarget.value)}
                className="h-14 text-3xl! font-semibold tabular-nums"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="task-title">Task</FieldLabel>
              <Input
                id="task-title"
                placeholder="e.g. Drink water, Stand-up, Take vitamins"
                value={title}
                maxLength={120}
                onChange={(event) => setTitle(event.currentTarget.value)}
              />
            </Field>

            <Field>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel>Repeat</FieldLabel>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setDays(EVERY_DAY)}
                  >
                    Every day
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setDays(WEEKDAYS)}
                  >
                    Weekdays
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={days === ONCE}
                    onClick={() => setDays(ONCE)}
                  >
                    Untick all
                  </Button>
                </div>
              </div>
              <ToggleGroup
                multiple
                variant="outline"
                spacing={1}
                className="w-full justify-between"
                value={selected}
                onValueChange={(value) =>
                  setDays(value.reduce((bits, day) => bits | (1 << Number(day)), 0))
                }
              >
                {WEEK.map((day) => (
                  <ToggleGroupItem
                    key={day}
                    value={String(day)}
                    aria-label={DAY_LABELS[day]}
                    className="size-9 rounded-full aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90"
                  >
                    {DAY_LETTERS[day]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription>
                {days === ONCE
                  ? "No days picked: rings once, then switches off."
                  : formatDays(days)}
              </FieldDescription>
            </Field>
          </FieldGroup>

          <DialogFooter className="sm:justify-between">
            {onDelete ? (
              <Button type="button" variant="ghost" className="text-destructive" onClick={onDelete}>
                <Trash2Icon data-icon="inline-start" />
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!canSave}>
                Save
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
