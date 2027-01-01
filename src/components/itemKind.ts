import { AlarmClock, NotebookPen, SquareKanban, Users, type LucideIcon } from "lucide-react";
import type { TrashKind } from "../lib/trash";

/** The same icons as in the sidebar. */
export const ITEM_ICON: Record<TrashKind, LucideIcon> = {
  note: NotebookPen,
  todo: SquareKanban,
  daily: AlarmClock,
  person: Users,
};

export const ITEM_LABEL: Record<TrashKind, string> = {
  note: "Note",
  todo: "Todo",
  daily: "Daily task",
  person: "Family",
};
