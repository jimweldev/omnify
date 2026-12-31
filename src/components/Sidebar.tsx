import { Settings, Timer } from "lucide-react";
import { PHASE_LABEL, pomodoroAt, useNow } from "../lib/pomodoro";

export type Page = "pomodoro" | "settings";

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
  const itemClass = (id: Page) =>
    `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${
      page === id ? "bg-surface font-medium shadow-xs" : "text-muted hover:bg-hover hover:text-ink"
    }`;

  return (
    <nav aria-label="Main" className="flex w-52 shrink-0 flex-col gap-1 px-2 pt-1 pb-3">
      <button
        type="button"
        aria-current={page === "pomodoro" ? "page" : undefined}
        onClick={() => onNavigate("pomodoro")}
        className={itemClass("pomodoro")}
      >
        <Timer size={18} strokeWidth={1.75} aria-hidden="true" />
        Pomodoro
        <TimeLeft />
      </button>
      <button
        type="button"
        aria-current={page === "settings" ? "page" : undefined}
        onClick={() => onNavigate("settings")}
        className={`mt-auto ${itemClass("settings")}`}
      >
        <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
        Settings
      </button>
    </nav>
  );
}
