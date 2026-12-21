import type { LucideIcon } from "lucide-react"
import { CoffeeIcon, DownloadIcon, RefreshCwIcon, TimerIcon } from "lucide-react"
import { cn } from "cn"

import { usePomodoroClock } from "@/hooks/use-pomodoro"
import type { UpdaterApi } from "@/hooks/use-updater"
import { formatCountdown } from "@/lib/pomodoro"

export interface NavItem<V extends string> {
  value: V
  label: string
  icon: LucideIcon
  /** A small count shown beside the label, hidden when 0 or absent. */
  badge?: number
}

/** The app's left sidebar: brand, screens, and a live Pomodoro timer. */
export function AppNav<V extends string>({
  items,
  value,
  onChange,
  pomodoroValue,
  updater,
}: {
  items: NavItem<V>[]
  value: V
  onChange: (value: V) => void
  /** The screen the mini timer opens. */
  pomodoroValue: V
  updater: UpdaterApi
}) {
  return (
    <aside className="flex w-15 flex-none flex-col gap-4 border-r bg-sidebar p-2.5 lg:w-56 lg:p-3">
      <div className="flex h-9 items-center gap-2.5 px-1">
        <div className="flex size-8 flex-none items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground shadow-sm">
          o
        </div>
        <span className="hidden text-[15px] font-semibold tracking-tight lg:inline">
          omnify
        </span>
      </div>

      <nav aria-label="Screens" className="flex flex-col gap-1">
        {items.map((item) => {
          const active = item.value === value
          const Icon = item.icon
          return (
            <button
              key={item.value}
              type="button"
              aria-current={active ? "page" : undefined}
              title={item.label}
              onClick={() => onChange(item.value)}
              className={cn(
                "group/nav relative flex h-9 items-center justify-center gap-3 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors outline-none lg:justify-start",
                "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
                active && "bg-sidebar-accent text-sidebar-accent-foreground",
              )}
            >
              {active && (
                <span className="absolute top-2 bottom-2 -left-2.5 w-0.75 rounded-r-full bg-primary lg:-left-3" />
              )}
              <Icon className={cn("size-4.5 flex-none", active && "text-primary")} />
              <span className="hidden lg:inline">{item.label}</span>
              {!!item.badge && (
                <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums lg:static lg:ml-auto lg:h-5 lg:min-w-5 lg:bg-sidebar-accent lg:text-xs lg:font-medium lg:text-muted-foreground lg:group-aria-[current=page]/nav:bg-background">
                  {item.badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <PomodoroMini
        active={value === pomodoroValue}
        onOpen={() => onChange(pomodoroValue)}
      />

      <UpdateButton updater={updater} />
    </aside>
  )
}

function UpdateButton({ updater }: { updater: UpdaterApi }) {
  const { version, status, available, progress } = updater
  const offering = status === "available" || (status === "error" && available)
  const label =
    status === "checking"
      ? "Checking…"
      : status === "downloading"
        ? progress === null
          ? "Downloading…"
          : `Downloading ${progress}%`
        : offering
          ? `Update to ${available}`
          : "Check for updates"

  return (
    <button
      type="button"
      title={version ? `omnify ${version} · ${label}` : label}
      disabled={status === "checking" || status === "downloading"}
      onClick={() => void (offering ? updater.install() : updater.checkNow())}
      className={cn(
        "-mt-2 flex h-8 items-center justify-center gap-2 rounded-lg px-2.5 text-xs text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none lg:justify-start",
        offering && "bg-primary/10 font-medium text-primary hover:bg-primary/15 hover:text-primary",
      )}
    >
      {offering || status === "downloading" ? (
        <DownloadIcon className={cn("size-3.5 flex-none", status === "downloading" && "animate-pulse")} />
      ) : (
        <RefreshCwIcon className={cn("size-3.5 flex-none", status === "checking" && "animate-spin")} />
      )}
      <span className="hidden truncate lg:inline">{label}</span>
      {version && !offering && status !== "downloading" && (
        <span className="ml-auto hidden tabular-nums lg:inline">v{version}</span>
      )}
    </button>
  )
}

function PomodoroMini({ active, onOpen }: { active: boolean; onOpen: () => void }) {
  const state = usePomodoroClock()
  const isFocus = state.phase === "focus"
  const Icon = isFocus ? TimerIcon : CoffeeIcon

  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${isFocus ? "Focus" : "Break"} · ${formatCountdown(state.secondsLeft)} left`}
      className={cn(
        "mt-auto flex flex-col items-center gap-2 rounded-xl border bg-card p-2 text-left shadow-xs transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50 lg:items-stretch lg:p-3",
        active && "invisible",
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "flex size-6 flex-none items-center justify-center rounded-md",
            isFocus ? "bg-focus/15 text-focus" : "bg-success/15 text-success",
          )}
        >
          <Icon className="size-3.5" />
        </span>
        <span className="hidden text-xs font-medium text-muted-foreground lg:inline">
          {isFocus ? "Focus" : "Break"}
        </span>
        <span className="hidden text-sm font-semibold tabular-nums lg:ml-auto lg:inline">
          {formatCountdown(state.secondsLeft)}
        </span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", isFocus ? "bg-focus" : "bg-success")}
          style={{ width: `${state.progress}%` }}
        />
      </div>
    </button>
  )
}
