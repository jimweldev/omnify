import { useEffect, useMemo, useRef, useState } from "react";
import type { Person } from "../lib/family";
import { closeRelatives, collapse, focusFamily, linksOf, reveal } from "../lib/familyFocus";

const SCOPE_KEY = "family.scope";
const EXTENDED_KEY = "family.extended";

export type Scope = "focus" | "everyone";

function savedExtended(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(EXTENDED_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Which part of the family the tree shows. Whoever is selected becomes visible, and `onHide` is
 * called when collapsing hides them again.
 */
export function useFocusedFamily(
  people: Person[] | null,
  selectedId: string | undefined,
  onHide: () => void,
) {
  const [scope, setScope] = useState<Scope>(() =>
    localStorage.getItem(SCOPE_KEY) === "everyone" ? "everyone" : "focus",
  );
  const [extended, setExtended] = useState(savedExtended);
  const close = useMemo(() => closeRelatives(people ?? []), [people]);
  const hasFocus = !!people?.some(({ focus }) => focus);
  const collapsed = hasFocus && scope === "focus";

  useEffect(() => localStorage.setItem(SCOPE_KEY, scope), [scope]);
  useEffect(() => localStorage.setItem(EXTENDED_KEY, JSON.stringify(extended)), [extended]);

  // New relatives are shown, even if they would be hidden.
  const links = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!people) return;
    const before = links.current;
    links.current = linksOf(people);
    const added = before ? [...links.current].filter((link) => !before.has(link)) : [];
    const ids = new Set(added.flatMap((link) => link.split(" ")));
    if (selectedId) ids.add(selectedId);
    if (!collapsed || !ids.size) return;
    setExtended((current) =>
      [...ids]
        .filter((id) => close.has(id))
        .reduce((result, id) => reveal(people, close, result, id) ?? result, current),
    );
  }, [people, close, collapsed, selectedId]);

  const focused = useMemo(
    () => (people && collapsed ? focusFamily(people, close, extended, selectedId) : null),
    [people, close, collapsed, extended, selectedId],
  );

  function shrink(next: string[]) {
    setExtended(next);
    if (!people || !selectedId) return;
    if (!focusFamily(people, close, next, selectedId).visible.has(selectedId)) onHide();
  }

  return {
    scope,
    setScope,
    hasFocus,
    /** Null while everyone is shown. */
    focused,
    extend: (id: string) => setExtended((current) => [...new Set([...current, id])]),
    collapse: (id: string) => shrink(collapse(people ?? [], close, extended, id)),
    collapseAll: () => shrink([]),
  };
}
