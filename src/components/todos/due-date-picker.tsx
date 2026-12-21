import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { todayKey } from "@/lib/tasks"
import { dateToKey, keyToDate } from "@/lib/todos"

function addDays(days: number): string {
  const now = new Date()
  return todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days))
}

/**
 * A calendar in a popover, with Today / Tomorrow / Next week shortcuts.
 * `trigger` is the button that opens it.
 */
export function DueDatePicker({
  value,
  onChange,
  trigger,
}: {
  value: string | null
  onChange: (value: string | null) => void
  trigger: React.ReactElement
}) {
  const [open, setOpen] = useState(false)

  function pick(next: string | null) {
    onChange(next)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} />
      <PopoverContent className="w-auto gap-2 p-2" align="end">
        <div className="flex gap-1">
          <Button variant="ghost" size="xs" onClick={() => pick(addDays(0))}>
            Today
          </Button>
          <Button variant="ghost" size="xs" onClick={() => pick(addDays(1))}>
            Tomorrow
          </Button>
          <Button variant="ghost" size="xs" onClick={() => pick(addDays(7))}>
            Next week
          </Button>
          {value && (
            <Button
              variant="ghost"
              size="xs"
              className="ml-auto text-destructive"
              onClick={() => pick(null)}
            >
              Clear
            </Button>
          )}
        </div>
        <Calendar
          mode="single"
          selected={value ? keyToDate(value) : undefined}
          defaultMonth={value ? keyToDate(value) : undefined}
          onSelect={(date) => pick(date ? dateToKey(date) : null)}
        />
      </PopoverContent>
    </Popover>
  )
}
