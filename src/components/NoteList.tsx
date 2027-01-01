import { useState } from "react";
import { ChevronRight, Pencil, Pin, Plus } from "lucide-react";
import type { Folder, NoteSummary } from "../lib/notes";

const COLLAPSED_KEY = "notes.collapsed";
/** Id of the group for notes without a folder. */
const LOOSE = "loose";

interface Group {
  id: string;
  name: string;
  /** Only for a folder. */
  folder?: Folder;
  notes: NoteSummary[];
}

/** Pinned notes come first in their group. The rest keep their order. */
function groupNotes(notes: NoteSummary[], folders: Folder[]): Group[] {
  const inFolder = (id: string | null) =>
    notes
      .filter((note) => note.folderId === id)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return [
    ...folders.map((folder) => ({ ...folder, folder, notes: inFolder(folder.id) })),
    { id: LOOSE, name: "No folder", notes: inFolder(null) },
  ].filter((group: Group) => group.folder || group.notes.length);
}

function loadCollapsed(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** The time for today's notes, otherwise the date. */
function formatUpdated(date: Date) {
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

interface Props {
  notes: NoteSummary[];
  folders: Folder[];
  openId: string | undefined;
  /** Shows every match, also in collapsed groups. */
  searching: boolean;
  onOpen: (id: string) => void;
  onAdd: (folderId: string) => void;
  onEditFolder: (folder: Folder) => void;
}

const smallButtonClass =
  "grid size-7 shrink-0 place-items-center rounded-md text-muted opacity-0 group-focus-within/head:opacity-100 group-hover/head:opacity-100 hover:bg-hover hover:text-ink";

export default function NoteList({
  notes,
  folders,
  openId,
  searching,
  onOpen,
  onAdd,
  onEditFolder,
}: Props) {
  const [collapsed, setCollapsed] = useState(loadCollapsed);

  function setOpen(id: string, open: boolean) {
    const next = collapsed.filter((other) => other !== id);
    if (!open) next.push(id);
    setCollapsed(next);
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
  }

  const list = (items: NoteSummary[]) => (
    <ul className="space-y-0.5">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            aria-current={openId === item.id ? "true" : undefined}
            onClick={() => onOpen(item.id)}
            className={`w-full rounded-lg px-3 py-2 text-left ${
              openId === item.id ? "bg-hover" : "hover:bg-hover/50"
            }`}
          >
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <span className="truncate">
                {item.title.trim() || item.text.trim().split("\n")[0] || "Untitled note"}
              </span>
              {item.pinned && (
                <>
                  <Pin size={12} className="ml-auto shrink-0 text-muted" aria-hidden="true" />
                  <span className="sr-only">Pinned</span>
                </>
              )}
            </span>
            <span className="block truncate text-xs text-muted">
              {formatUpdated(item.updatedAt)} {item.text.slice(0, 100)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  const groups = groupNotes(notes, folders).filter((group) => !searching || group.notes.length);
  // Without anything to tell apart, headings would only be in the way.
  if (!folders.length) return list(groups[0]?.notes ?? []);

  return (
    <div className="space-y-2">
      {groups.map(({ id, name, folder, notes }) => {
        const open = searching || !collapsed.includes(id);
        return (
          <section key={id} aria-label={name}>
            <div className="group/head flex items-center">
              <h2 className="min-w-0 flex-1">
                <button
                  type="button"
                  aria-expanded={open}
                  disabled={searching}
                  onClick={() => setOpen(id, !open)}
                  className="flex w-full items-center gap-1 rounded-md py-1.5 pr-2 pl-1 text-left text-xs font-semibold text-muted enabled:hover:text-ink"
                >
                  <ChevronRight
                    size={14}
                    aria-hidden="true"
                    className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
                  />
                  <span className="truncate">{name}</span>
                  <span className="ml-1 font-normal tabular-nums">{notes.length}</span>
                </button>
              </h2>
              {folder && (
                <>
                  <button
                    type="button"
                    aria-label={`Edit folder ${name}`}
                    data-tooltip="Edit folder"
                    className={smallButtonClass}
                    onClick={() => onEditFolder(folder)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`New note in ${name}`}
                    data-tooltip="New note in this folder"
                    className={smallButtonClass}
                    onClick={() => {
                      setOpen(id, true);
                      onAdd(id);
                    }}
                  >
                    <Plus size={15} />
                  </button>
                </>
              )}
            </div>
            {open && list(notes)}
          </section>
        );
      })}
    </div>
  );
}
