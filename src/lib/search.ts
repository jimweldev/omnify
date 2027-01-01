import { describeDays, formatTime, listDaily } from "./daily";
import { describeAge, listFamily } from "./family";
import { listNotes } from "./notes";
import { loadBoard, STATUS_LABEL, STATUSES } from "./todos";
import type { TrashRef } from "./trash";

export interface SearchItem extends TrashRef {
  title: string;
  /** Searched too. Shown around the first match. */
  text: string;
  /** Shown when the match is in the title. */
  detail: string;
}

export interface SearchResult extends TrashRef {
  title: string;
  detail: string;
}

const MAX_RESULTS = 50;
const SNIPPET_BEFORE = 30;
const SNIPPET_LENGTH = 120;

/** Everything that can be found, newest notes first. */
export async function loadSearchItems(): Promise<SearchItem[]> {
  const [notes, board, tasks, family] = await Promise.all([
    listNotes(),
    loadBoard(),
    listDaily(),
    listFamily(),
  ]);
  return [
    ...notes.map(({ id, title, text }) => ({
      kind: "note" as const,
      id,
      title: title.trim() || text.trim().split("\n")[0] || "Untitled note",
      text,
      detail: text,
    })),
    ...STATUSES.flatMap((status) =>
      board[status].map(({ id, title }) => ({
        kind: "todo" as const,
        id,
        title,
        text: "",
        detail: STATUS_LABEL[status],
      })),
    ),
    ...tasks.map(({ id, name, time, days }) => ({
      kind: "daily" as const,
      id,
      title: name,
      text: "",
      detail: `${formatTime(time)}, ${describeDays(days)}`,
    })),
    ...family.people.map((person) => ({
      kind: "person" as const,
      id: person.id,
      title: person.name,
      text: [
        person.nickname,
        person.allergies,
        ...person.history.flatMap(({ title, notes }) => [title, notes]),
        person.notes,
      ]
        .filter(Boolean)
        .join("\n"),
      detail: describeAge(person),
    })),
  ];
}

/** The part of the text with the word, on one line. */
function snippet(text: string, word: string) {
  const line = text.replace(/\s+/g, " ").trim();
  const start = Math.max(0, line.toLowerCase().indexOf(word) - SNIPPET_BEFORE);
  const part = line.slice(start, start + SNIPPET_LENGTH);
  return `${start ? "…" : ""}${part}${start + SNIPPET_LENGTH < line.length ? "…" : ""}`;
}

/** Items with every word. Matches in the title come first. */
export function search(items: SearchItem[], query: string): SearchResult[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const inTitle: SearchResult[] = [];
  const inText: SearchResult[] = [];
  for (const { kind, id, title, text, detail } of items) {
    const lowTitle = title.toLowerCase();
    const missing = words.filter((word) => !lowTitle.includes(word));
    if (!missing.length) {
      inTitle.push({ kind, id, title, detail: snippet(detail, "") });
      continue;
    }
    const lowText = text.toLowerCase();
    if (missing.every((word) => lowText.includes(word))) {
      inText.push({ kind, id, title, detail: snippet(text, missing[0]) });
    }
  }
  return [...inTitle, ...inText].slice(0, MAX_RESULTS);
}
