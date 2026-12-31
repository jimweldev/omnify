import type { ReactNode } from "react";
import {
  AlarmClock,
  KeyRound,
  NotebookPen,
  Settings,
  SquareKanban,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { PHASE_LABEL, pomodoroAt, useNow } from "../lib/pomodoro";

export type Page = "pomodoro" | "todo" | "daily" | "notes" | "vault" | "settings";

interface Props {
  page: Page;
  onNavigate: (page: Page) => void;
}

/** Time left, shown next to Pomodoro so it is visible from every page. */
function TimeLeft() {
  const { phase, timeLeft } = pomodoroAt(useNow());
  return (
    <span className="ml-auto flex items-center gap-1.5 text-xs font-normal tabular-nums">
      <span
        className={`size-2 rounded-full ${phase === "work" ? "bg-work" : "bg-break"}`}
        aria-hidden="true"
      />
      <span className="sr-only">{PHASE_LABEL[phase]}, time left</span>
      {timeLeft}
    </span>
  );
}

export default function Sidebar({ page, onNavigate }: Props) {
  const item = (id: Page, label: string, Icon: LucideIcon, extra?: ReactNode) => (
    <button
      type="button"
      aria-current={page === id ? "page" : undefined}
      onClick={() => onNavigate(id)}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${
        page === id
          ? "bg-surface font-medium shadow-xs"
          : "text-muted hover:bg-hover hover:text-ink"
      }`}
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      {label}
      {extra}
    </button>
  );

  return (
    <nav aria-label="Main" className="flex w-52 shrink-0 flex-col gap-1 px-2 pt-1 pb-3">
      {item("pomodoro", "Pomodoro", Timer, <TimeLeft />)}
      {item("todo", "Todo", SquareKanban)}
      {item("daily", "Daily tasks", AlarmClock)}
      {item("notes", "Notes", NotebookPen)}
      {item("vault", "Vault", KeyRound)}
      <div className="mt-auto">{item("settings", "Settings", Settings)}</div>
    </nav>
  );
}
