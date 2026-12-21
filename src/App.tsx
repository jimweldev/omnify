import { lazy, Suspense, useState } from "react"
import {
  ListChecksIcon,
  ListTodoIcon,
  NotebookPenIcon,
  SettingsIcon,
  ShieldCheckIcon,
  TimerIcon,
} from "lucide-react"

import { AppNav, type NavItem } from "@/components/app-nav"
import { SettingsView } from "@/components/settings/settings-view"
import { TitleBar } from "@/components/title-bar"
import { VaultView } from "@/components/vault/vault-view"
import { PomodoroView } from "@/components/pomodoro/pomodoro-view"
import { AlarmDialog } from "@/components/tasks/alarm-dialog"
import { TasksView } from "@/components/tasks/tasks-view"
import { TodosView } from "@/components/todos/todos-view"
import { Toaster } from "@/components/ui/sonner"
import { Spinner } from "@/components/ui/spinner"
import { usePomodoroChime } from "@/hooks/use-pomodoro"
import { useTaskAlarms, useTasks } from "@/hooks/use-tasks"
import { useUpdater } from "@/hooks/use-updater"
import { useAppSettings } from "@/hooks/use-app-settings"
import { unlockAudio } from "@/lib/chime"
import { isScheduledToday } from "@/lib/tasks"

// Loaded on first use: the rich text editor is large.
const NotesView = lazy(() =>
  import("@/components/notes/notes-view").then((m) => ({ default: m.NotesView })),
)

const VIEWS = ["pomodoro", "tasks", "todos", "notes", "vault", "settings"] as const
type View = (typeof VIEWS)[number]
const VIEW_KEY = "app:view"

function loadView(): View {
  const saved = localStorage.getItem(VIEW_KEY)
  return VIEWS.includes(saved as View) ? (saved as View) : "pomodoro"
}

function App() {
  // At the root so the chime plays whichever screen is open.
  const chime = usePomodoroChime()
  // Also at the root: alarms must ring whichever screen is open.
  const tasks = useTasks()
  const alarms = useTaskAlarms(tasks, chime)
  const updater = useUpdater()
  // Also at the root: registers the show-app shortcut at launch.
  const settings = useAppSettings()
  const [view, setView] = useState<View>(loadView)
  // Once opened, Notes stays mounted (just hidden) so unsaved edits survive
  // a trip to the Pomodoro tab.
  const [notesOpened, setNotesOpened] = useState(view === "notes")

  const tasksLeft = tasks.tasks.filter(
    (task) => isScheduledToday(task, new Date()) && task.doneOn !== tasks.today,
  ).length
  const navItems: NavItem<View>[] = [
    { value: "pomodoro", label: "Pomodoro", icon: TimerIcon },
    { value: "tasks", label: "Daily tasks", icon: ListTodoIcon, badge: tasksLeft },
    { value: "todos", label: "Todos", icon: ListChecksIcon },
    { value: "notes", label: "Notes", icon: NotebookPenIcon },
    { value: "vault", label: "Vault", icon: ShieldCheckIcon },
    { value: "settings", label: "Settings", icon: SettingsIcon, bottom: true },
  ]

  function changeView(next: View) {
    setView(next)
    if (next === "notes") setNotesOpened(true)
    localStorage.setItem(VIEW_KEY, next)
  }

  return (
    <div className="flex h-svh flex-col" onPointerDown={unlockAudio}>
      <TitleBar title={navItems.find((item) => item.value === view)?.label} />
      <div className="flex min-h-0 flex-1">
        <AppNav
          items={navItems}
          value={view}
          onChange={changeView}
          pomodoroValue="pomodoro"
          updater={updater}
        />

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {view === "pomodoro" && (
            <PomodoroView
              volume={chime.volume}
              sound={chime.sound}
              onOpenSettings={() => changeView("settings")}
            />
          )}
          {view === "tasks" && <TasksView {...tasks} />}
          {view === "todos" && <TodosView />}
          {view === "vault" && <VaultView active />}
          {view === "settings" && (
            <SettingsView settings={settings} chime={chime} updater={updater} />
          )}
          {notesOpened && (
            <div
              className={view === "notes" ? "flex min-h-0 flex-1 flex-col" : "hidden"}
            >
              <Suspense
                fallback={
                  <div className="flex flex-1 items-center justify-center">
                    <Spinner />
                  </div>
                }
              >
                <NotesView active={view === "notes"} />
              </Suspense>
            </div>
          )}
        </main>
      </div>

      <AlarmDialog {...alarms} />
      <Toaster position="bottom-right" />
    </div>
  )
}

export default App
