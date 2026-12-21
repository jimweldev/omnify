import { AlarmClockIcon, CheckIcon, TimerResetIcon } from "lucide-react"

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import type { RingingAlarms } from "@/hooks/use-tasks"
import { formatMinute } from "@/lib/tasks"

/** The "alarm is ringing" screen: snooze, dismiss, or mark the task done. */
export function AlarmDialog({ ringing, snoozeMinutes, dismiss, snooze, markDone }: RingingAlarms) {
  const alarm = ringing[0]
  const waiting = ringing.length - 1

  return (
    <AlertDialog open={alarm !== undefined}>
      {alarm && (
        <AlertDialogContent size="sm">
          <AlertDialogHeader className="items-center text-center">
            <div className="mb-2 flex size-14 animate-pulse items-center justify-center rounded-full bg-primary/10 text-primary">
              <AlarmClockIcon className="size-7" />
            </div>
            <p className="text-4xl font-semibold tracking-tight tabular-nums">
              {formatMinute(alarm.minute)}
            </p>
            <AlertDialogTitle className="text-lg">{alarm.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {alarm.snoozed ? "Snoozed reminder" : "Daily task reminder"}
              {waiting > 0 && ` · ${waiting} more waiting`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-2">
            <Button size="lg" onClick={() => markDone(alarm)}>
              <CheckIcon data-icon="inline-start" />
              Mark done
            </Button>
            <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:flex-none">
              <Button variant="outline" onClick={() => snooze(alarm)}>
                <TimerResetIcon data-icon="inline-start" />
                Snooze {snoozeMinutes} min
              </Button>
              <Button variant="outline" onClick={() => dismiss(alarm)}>
                Dismiss
              </Button>
            </AlertDialogFooter>
          </div>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}
