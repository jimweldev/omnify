import { relativesOf, type Person } from "./family";

/** Who appears when each person is extended. */
type Close = Map<string, Set<string>>;

/**
 * Parents, partners, children and siblings, and the other parents of the children, so a child
 * never appears without them.
 */
export function closeRelatives(people: Person[]): Close {
  return new Map(
    people.map((person) => {
      const { parents, partners, children, siblings } = relativesOf(people, person);
      const close = new Set(
        [...parents, ...partners, ...children, ...siblings].map((other) => other.person.id),
      );
      for (const { person: child } of children) {
        for (const parent of relativesOf(people, child).parents) close.add(parent.person.id);
      }
      close.delete(person.id);
      return [person.id, close];
    }),
  );
}

/** The shortest way from any of the people to someone, both included. */
function findPath(from: Iterable<string>, to: string, next: (id: string) => Iterable<string>) {
  const before = new Map<string, string | null>();
  for (const id of from) before.set(id, null);
  const waiting = [...before.keys()];
  for (let index = 0; index < waiting.length && !before.has(to); index += 1) {
    for (const id of next(waiting[index])) {
      if (before.has(id)) continue;
      before.set(id, waiting[index]);
      waiting.push(id);
    }
  }
  if (!before.has(to)) return null;
  const path: string[] = [];
  for (let id: string | null | undefined = to; id; id = before.get(id)) path.unshift(id);
  return path;
}

/**
 * The focus members, their close relatives, and the people who connect them. Their brothers and
 * sisters are left out, since those can be many.
 */
function startingPeople(people: Person[], close: Close) {
  const members = people.filter((person) => person.focus);
  const focus = members.map(({ id }) => id);
  const shown = new Set(
    members.flatMap((person) => {
      const siblings = new Set(relativesOf(people, person).siblings.map((other) => other.person.id));
      return [person.id, ...[...(close.get(person.id) ?? [])].filter((id) => !siblings.has(id))];
    }),
  );
  if (focus.length < 2) return shown;

  // Only relations with a line in the tree. Siblings are connected by their parents.
  const byId = new Map(people.map((person) => [person.id, person]));
  const parentsOf = (id: string) =>
    (byId.get(id)?.parents ?? []).map((parent) => parent.id).filter((parent) => byId.has(parent));
  const lines = new Map(
    people.map((person) => {
      const { parents, partners, children } = relativesOf(people, person);
      return [person.id, [...parents, ...children, ...partners].map((other) => other.person.id)];
    }),
  );
  const reached = new Set([focus[0]]);
  for (const id of focus.slice(1)) {
    const path = findPath(reached, id, (next) => lines.get(next) ?? []);
    if (!path) continue;
    path.forEach((step, index) => {
      reached.add(step);
      shown.add(step);
      const previous = path[index - 1];
      if (!previous) return;
      // Both parents, where the way goes from a parent to a child or back.
      for (const [child, parent] of [
        [step, previous],
        [previous, step],
      ]) {
        const parents = parentsOf(child);
        if (parents.includes(parent)) for (const both of parents) shown.add(both);
      }
    });
  }
  return shown;
}

export interface Focused {
  visible: Set<string>;
  /** How many close relatives are hidden, by id. Only for those with any. */
  hidden: Map<string, number>;
  /** Who can be collapsed. */
  collapsible: Set<string>;
}

function extend(start: Set<string>, extended: string[], close: Close) {
  const visible = new Set(start);
  const waiting = new Set(extended);
  for (let changed = true; changed; ) {
    changed = false;
    // Only from people who are visible themselves, so collapsing one hides the rest too.
    for (const id of waiting) {
      if (!visible.has(id)) continue;
      waiting.delete(id);
      for (const other of close.get(id) ?? []) visible.add(other);
      changed = true;
    }
  }
  return visible;
}

/**
 * Who to show of a family with focus members. `selectedId` is shown too if they aren't related
 * to any of them, since extending the tree can't reach them.
 */
export function focusFamily(
  people: Person[],
  close: Close,
  extended: string[],
  selectedId?: string,
): Focused {
  const start = startingPeople(people, close);
  if (selectedId && close.has(selectedId) && !reveal(people, close, [], selectedId)) {
    start.add(selectedId);
  }
  const visible = extend(start, extended, close);
  const hidden = new Map<string, number>();
  for (const id of visible) {
    const count = [...(close.get(id) ?? [])].filter((other) => !visible.has(other)).length;
    if (count) hidden.set(id, count);
  }
  const collapsible = extended.filter(
    (id) =>
      visible.has(id) &&
      extend(
        start,
        extended.filter((other) => other !== id),
        close,
      ).size < visible.size,
  );
  return { visible, hidden, collapsible: new Set(collapsible) };
}

/** Who to extend so that someone is visible, or null if they aren't related to who is. */
export function reveal(people: Person[], close: Close, extended: string[], id: string) {
  const visible = extend(startingPeople(people, close), extended, close);
  if (visible.has(id)) return extended;
  const path = findPath(visible, id, (next) => close.get(next) ?? []);
  return path && [...new Set([...extended, ...path.slice(0, -1)])];
}

/** Hides who appeared by extending someone, with everyone who was extended from there. */
export function collapse(people: Person[], close: Close, extended: string[], id: string) {
  const rest = extended.filter((other) => other !== id);
  const visible = extend(startingPeople(people, close), rest, close);
  return rest.filter((other) => visible.has(other));
}

/** Every link between two people, to find out which are new. */
export const linksOf = (people: Person[]) =>
  new Set(
    people.flatMap(({ id, parents, partners }) =>
      [...parents, ...partners].map((other) => `${id} ${other.id}`),
    ),
  );
