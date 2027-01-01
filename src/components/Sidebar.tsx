import type { ReactNode } from "react";
import {
  AlarmClock,
  Box,
  ChessKnight,
  CircleAlert,
  KeyRound,
  NotebookPen,
  Search,
  Settings,
  SquareKanban,
  Timer,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { PHASE_LABEL, pomodoroAt, useNow } from "../lib/pomodoro";

export type Page =
  | "pomodoro"
  | "todo"
  | "daily"
  | "actions"
  | "notes"
  | "family"
  | "chess"
  | "cube"
  | "vault"
  | "trash"
  | "settings";

interface Props {
  page: Page;
  onNavigate: (page: Page) => void;
  onSearch: () => void;
  updateAvailable: boolean;
  actionItems: number;
}

function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="ml-auto rounded-full bg-ink px-2 py-0.5 text-xs font-medium text-frame tabular-nums">
      {children}
    </span>
  );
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

export default function Sidebar({
  page,
  onNavigate,
  onSearch,
  updateAvailable,
  actionItems,
}: Props) {
  const item = (id: Page, label: string, Icon: LucideIcon, extra?: ReactNode) => (
    <button
      type="button"
      aria-current={page === id ? "page" : undefined}
      onClick={() => onNavigate(id)}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${
        page === id
          ? "bg-surface font-medium"
          : "text-muted hover:bg-hover hover:text-ink"
      }`}
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      {label}
      {extra}
    </button>
  );

  return (
    <nav aria-label="Main" className="frame flex w-52 shrink-0 flex-col gap-1 px-2 pt-1 pb-3">
      <button
        type="button"
        aria-keyshortcuts="Control+K"
        onClick={onSearch}
        className="mb-1 flex w-full items-center gap-3 rounded-lg border border-line-strong px-3 py-1.5 text-left text-sm text-muted hover:bg-hover hover:text-ink"
      >
        <Search size={16} strokeWidth={1.75} aria-hidden="true" />
        Search
        <span className="ml-auto text-xs">Ctrl+K</span>
      </button>
      {item("pomodoro", "Pomodoro", Timer, <TimeLeft />)}
      {item("todo", "Todo", SquareKanban)}
      {item("daily", "Daily tasks", AlarmClock)}
      {item("actions", "Action items", CircleAlert, !!actionItems && <Badge>{actionItems}</Badge>)}
      {item("notes", "Notes", NotebookPen)}
      {item("family", "Family", Users)}
      {item("chess", "Chess", ChessKnight)}
      {item("cube", "Rubik's Cube", Box)}
      {item("vault", "Vault", KeyRound)}
      <div className="mt-auto space-y-1">
        {item("trash", "Trash", Trash2)}
        {item(
          "settings",
          "Settings",
          Settings,
          updateAvailable && (
            <Badge>
              Update<span className="sr-only"> available</span>
            </Badge>
          ),
        )}
      </div>
    </nav>
  );
}
