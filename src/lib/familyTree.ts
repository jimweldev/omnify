import type { Person } from "./family";

export const CARD_WIDTH = 184;
export const CARD_HEIGHT = 60;
const PARTNER_GAP = 28;
const GROUP_GAP = 44;
const ROW_GAP = 92;
const ROW_HEIGHT = CARD_HEIGHT + ROW_GAP;
/** Between the lines of families in the same row, so they don't run over each other. */
const LANE = 12;
const LANES_TOP = 20;
const LANES_HEIGHT = 56;
/** Vertical lines closer than this look like one. */
const CLEARANCE = 8;
const SWEEPS = 30;
/** People without relatives are put in columns this high. */
const LOOSE_ROWS = 4;

export interface TreeLine {
  path: string;
  /** Step and adoptive families, and couples who separated. */
  dashed: boolean;
}

export interface Tree {
  /** The top left corner of each card, by id. */
  cards: Map<string, { x: number; y: number }>;
  lines: TreeLine[];
  width: number;
  height: number;
}

/** The line from parents to their children. */
interface Shape {
  starts: { x: number; y: number }[];
  ends: { x: number; y: number }[];
  dashed: boolean;
  top: number;
  from: number;
  to: number;
}

/** Partners, and parents of the same child. They are next to each other. */
interface Group {
  members: string[];
  row: number;
  /** The middle. */
  x: number;
}

/** Children with the same parents. */
interface Household {
  parents: string[];
  children: string[];
  dashed: boolean;
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const pairKey = (a: string, b: string) => [a, b].sort().join("|");

function findHouseholds(people: Person[]) {
  const known = new Set(people.map(({ id }) => id));
  const households = new Map<string, Household>();
  for (const { id, parents } of people) {
    for (const dashed of [false, true]) {
      const ids = parents
        .filter((parent) => known.has(parent.id) && (parent.kind !== "birth") === dashed)
        .map((parent) => parent.id)
        .sort();
      if (!ids.length) continue;
      const key = `${dashed} ${ids.join("|")}`;
      const household = households.get(key) ?? { parents: ids, children: [], dashed };
      household.children.push(id);
      households.set(key, household);
    }
  }
  return [...households.values()];
}

/** Couples by both ids, and whether they separated. */
function findCouples(people: Person[], households: Household[]) {
  const known = new Set(people.map(({ id }) => id));
  const couples = new Map<string, { ids: [string, string]; separated: boolean }>();
  for (const { id, partners } of people) {
    for (const partner of partners) {
      if (!known.has(partner.id) || partner.id === id) continue;
      couples.set(pairKey(id, partner.id), {
        ids: [id, partner.id],
        separated: partner.separated,
      });
    }
  }
  for (const { parents } of households) {
    for (let index = 1; index < parents.length; index += 1) {
      const ids: [string, string] = [parents[index - 1], parents[index]];
      if (!couples.has(pairKey(...ids))) couples.set(pairKey(...ids), { ids, separated: false });
    }
  }
  return [...couples.values()];
}

/** Sets of ids that are connected, in the order of `ids`. */
function connected(ids: string[], edges: [string, string][]) {
  const neighbors = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const [a, b] of edges) {
    neighbors.get(a)?.push(b);
    neighbors.get(b)?.push(a);
  }
  const seen = new Set<string>();
  const sets: string[][] = [];
  const walk = (id: string, found: string[]) => {
    if (seen.has(id)) return;
    seen.add(id);
    found.push(id);
    for (const next of neighbors.get(id) ?? []) walk(next, found);
  };
  // Starting with who has the fewest partners puts someone with two between them.
  const byFewest = [...ids].sort(
    (a, b) => (neighbors.get(a)?.length ?? 0) - (neighbors.get(b)?.length ?? 0),
  );
  for (const id of byFewest) {
    const found: string[] = [];
    walk(id, found);
    if (found.length) sets.push(found);
  }
  return sets;
}

/**
 * The places closest to the wanted ones that keep the order and the distance between
 * neighbors. Neighbors that want to be too close move as one block.
 */
function spread(wanted: number[], distances: number[]) {
  let offset = 0;
  const offsets = wanted.map((_, index) => (offset += index ? distances[index - 1] : 0));
  const blocks: { sum: number; count: number }[] = [];
  wanted.forEach((value, index) => {
    blocks.push({ sum: value - offsets[index], count: 1 });
    for (;;) {
      const last = blocks[blocks.length - 1];
      const before = blocks[blocks.length - 2];
      if (!before || before.sum / before.count <= last.sum / last.count) break;
      before.sum += last.sum;
      before.count += last.count;
      blocks.pop();
    }
  });
  const places = blocks.flatMap(({ sum, count }) => Array<number>(count).fill(sum / count));
  return places.map((place, index) => place + offsets[index]);
}

const widthOf = ({ members }: Group) =>
  members.length * CARD_WIDTH + (members.length - 1) * PARTNER_GAP;

/** How far a member's middle is from the middle of the group. */
const offsetIn = ({ members }: Group, id: string) =>
  (members.indexOf(id) - (members.length - 1) / 2) * (CARD_WIDTH + PARTNER_GAP);

/** Puts parents above their children, and roots right above theirs. */
function assignRows(groups: Group[], edges: [Group, Group][]) {
  // Impossible data, such as someone being their own ancestor, must not go on forever.
  for (let round = 0; round < groups.length; round += 1) {
    let changed = false;
    for (const [parent, child] of edges) {
      if (child.row > parent.row) continue;
      child.row = parent.row + 1;
      changed = true;
    }
    if (!changed) break;
  }
  for (const group of groups) {
    const children = edges.flatMap(([parent, child]) => (parent === group ? [child.row] : []));
    const isRoot = !edges.some(([, child]) => child === group);
    if (isRoot && children.length) group.row = Math.max(group.row, Math.min(...children) - 1);
  }
  const used = [...new Set(groups.map(({ row }) => row))].sort((a, b) => a - b);
  for (const group of groups) group.row = used.indexOf(group.row);
  return used.length;
}

/** One set of relatives, starting at 0. */
function layoutRelatives(people: Person[], households: Household[], couples: [string, string][]) {
  const births = new Map(people.map(({ id, birth }) => [id, birth || "9999"]));
  const groups = connected(
    people.map(({ id }) => id),
    couples,
  ).map((members): Group => ({ members, row: 0, x: 0 }));
  const groupOf = new Map(groups.flatMap((group) => group.members.map((id) => [id, group])));
  const at = (id: string) => groupOf.get(id) as Group;
  const xOf = (id: string) => at(id).x + offsetIn(at(id), id);

  const edges = households.flatMap(({ parents, children }) =>
    parents.flatMap((parent) =>
      children
        .map((child): [Group, Group] => [at(parent), at(child)])
        .filter(([from, to]) => from !== to),
    ),
  );
  const rowCount = assignRows(groups, edges);

  // Start with every family together.
  const visited = new Set<Group>();
  const visit = (group: Group) => {
    if (visited.has(group)) return;
    visited.add(group);
    for (const [parent, child] of edges) if (parent === group) visit(child);
  };
  for (const group of [...groups].sort((a, b) => a.row - b.row)) visit(group);
  const rows = Array.from({ length: rowCount }, (_, row) =>
    [...visited].filter((group) => group.row === row),
  );

  const place = (row: Group[], wanted: number[]) => {
    const distances = row
      .slice(1)
      .map((group, index) => (widthOf(row[index]) + widthOf(group)) / 2 + GROUP_GAP);
    spread(wanted, distances).forEach((x, index) => {
      row[index].x = x;
    });
  };
  for (const row of rows) place(row, row.map(() => 0));

  /** The middle above a person, or undefined without parents in another group. */
  const parentsMiddle = (id: string) => {
    const middles = households
      .filter(({ parents, children }) => children.includes(id) && at(parents[0]) !== at(id))
      .map(({ parents }) => mean(parents.map(xOf)));
    return middles.length ? mean(middles) : undefined;
  };
  const underParents = (group: Group) => {
    const wanted = group.members.flatMap((id) => {
      const middle = parentsMiddle(id);
      return middle === undefined ? [] : [middle - offsetIn(group, id)];
    });
    return wanted.length ? mean(wanted) : undefined;
  };
  const overChildren = (group: Group) => {
    const wanted = households.flatMap(({ parents, children }) => {
      const here = parents.filter((id) => at(id) === group);
      const below = children.filter((id) => at(id) !== group);
      if (!here.length || !below.length) return [];
      return [mean(below.map(xOf)) - mean(here.map((id) => offsetIn(group, id)))];
    });
    return wanted.length ? mean(wanted) : undefined;
  };
  const firstBirth = ({ members }: Group) =>
    members
      .filter((id) => parentsMiddle(id) !== undefined)
      .map((id) => births.get(id) ?? "")
      .sort()[0] ?? "";

  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    const down = sweep % 2 === 0;
    for (const row of down ? rows : [...rows].reverse()) {
      if (sweep < SWEEPS / 2) {
        const keys = new Map(
          row.map((group) => {
            const middles = group.members.flatMap((id) => parentsMiddle(id) ?? []);
            if (middles.length) return [group, Math.round(down ? mean(middles) : group.x)];
            return [group, Math.round((down ? undefined : overChildren(group)) ?? group.x)];
          }),
        );
        // Brothers and sisters are in order of age.
        row.sort(
          (a, b) =>
            (keys.get(a) ?? 0) - (keys.get(b) ?? 0) ||
            firstBirth(a).localeCompare(firstBirth(b)),
        );
        for (const { members } of row) {
          const first = parentsMiddle(members[0]);
          const last = parentsMiddle(members[members.length - 1]);
          if (first !== undefined && last !== undefined && first > last) members.reverse();
        }
      }
      place(
        row,
        row.map((group) => (down ? underParents(group) : overChildren(group)) ?? group.x),
      );
    }
  }

  const left = Math.min(...groups.map((group) => group.x - widthOf(group) / 2));
  const right = Math.max(...groups.map((group) => group.x + widthOf(group) / 2));
  const cards = new Map(
    people.map(({ id }) => [
      id,
      { x: xOf(id) - CARD_WIDTH / 2 - left, y: at(id).row * ROW_HEIGHT },
    ]),
  );
  return { cards, width: right - left, height: rowCount * ROW_HEIGHT - ROW_GAP };
}

/** Where everyone goes, with the oldest generation at the top. */
export function layoutTree(people: Person[]): Tree {
  const households = findHouseholds(people);
  const couples = findCouples(people, households);
  const pairs = couples.map(({ ids }) => ids);
  const sets = connected(
    people.map(({ id }) => id),
    [
      ...pairs,
      ...households.flatMap(({ parents, children }) =>
        children.map((child): [string, string] => [parents[0], child]),
      ),
    ],
  );
  const related = sets.filter((ids) => ids.length > 1).sort((a, b) => b.length - a.length);
  const loose = sets.filter((ids) => ids.length === 1).flat();

  const cards: Tree["cards"] = new Map();
  let width = 0;
  let height = 0;
  for (const ids of related) {
    const inside = new Set(ids);
    const part = layoutRelatives(
      people.filter(({ id }) => inside.has(id)),
      households.filter(({ parents }) => inside.has(parents[0])),
      pairs.filter(([id]) => inside.has(id)),
    );
    const start = width ? width + GROUP_GAP * 2 : 0;
    for (const [id, { x, y }] of part.cards) cards.set(id, { x: x + start, y });
    width = start + part.width;
    height = Math.max(height, part.height);
  }
  const start = width ? width + GROUP_GAP * 2 : 0;
  loose.forEach((id, index) => {
    const x = start + Math.floor(index / LOOSE_ROWS) * (CARD_WIDTH + PARTNER_GAP);
    const y = (index % LOOSE_ROWS) * (CARD_HEIGHT + PARTNER_GAP);
    cards.set(id, { x, y });
    width = Math.max(width, x + CARD_WIDTH);
    height = Math.max(height, y + CARD_HEIGHT);
  });

  return { cards, lines: drawLines(cards, households, couples), width, height };
}

function drawLines(
  cards: Tree["cards"],
  households: Household[],
  couples: ReturnType<typeof findCouples>,
): TreeLine[] {
  const at = (id: string) => cards.get(id) as { x: number; y: number };
  const middle = (id: string) => at(id).x + CARD_WIDTH / 2;
  const lines: TreeLine[] = couples.map(({ ids: [a, b], separated }) => ({
    path: `M${middle(a)} ${at(a).y + CARD_HEIGHT / 2}L${middle(b)} ${at(b).y + CARD_HEIGHT / 2}`,
    dashed: separated,
  }));

  const shapes = households.map((household): Shape => {
    const { parents, children, dashed } = household;
    const top = Math.max(...parents.map((id) => at(id).y));
    const starts =
      parents.length > 1
        ? [{ x: mean(parents.map(middle)), y: top + CARD_HEIGHT / 2 }]
        : [{ x: middle(parents[0]), y: top + CARD_HEIGHT }];
    // Someone can have parents by birth and a step parent, so those lines end side by side.
    const ends = children.map((id) => ({ x: middle(id) + (dashed ? 14 : 0), y: at(id).y }));
    const xs = [...starts, ...ends].map(({ x }) => x);
    return { starts, ends, dashed, top, from: Math.min(...xs), to: Math.max(...xs) };
  });
  shapes.sort((a, b) => a.from - b.from);

  /** The parts of each lane that are taken, by the height of the row. */
  const lanes = new Map<number, [number, number][][]>();
  const laneOf = new Map<Shape, number>();
  const waiting = new Set<Shape>();
  const assignLane = (shape: Shape) => {
    if (laneOf.has(shape) || waiting.has(shape)) return;
    waiting.add(shape);
    // A line coming down from someone must turn before another one goes down to a child in the
    // same place. Otherwise the two look like one line, between people who aren't related.
    let first = 0;
    for (const other of shapes) {
      const meets = shape.ends.some((end) =>
        other.starts.some((start) => Math.abs(start.x - end.x) < CLEARANCE),
      );
      if (other === shape || other.top !== shape.top || !meets) continue;
      assignLane(other);
      first = Math.max(first, (laneOf.get(other) ?? -1) + 1);
    }
    const taken = lanes.get(shape.top) ?? [];
    lanes.set(shape.top, taken);
    let lane = first;
    while (taken[lane]?.some(([from, to]) => shape.to >= from && shape.from <= to)) lane += 1;
    while (taken.length <= lane) taken.push([]);
    taken[lane].push([shape.from, shape.to]);
    laneOf.set(shape, lane);
  };
  shapes.forEach(assignLane);

  for (const shape of shapes) {
    const { starts, ends, dashed, top, from, to } = shape;
    const spacing = Math.min(LANE, LANES_HEIGHT / (lanes.get(top)?.length ?? 1));
    const bar = top + CARD_HEIGHT + LANES_TOP + (laneOf.get(shape) ?? 0) * spacing;
    lines.push({
      path: [
        ...starts.map(({ x, y }) => `M${x} ${y}V${bar}`),
        `M${from} ${bar}H${to}`,
        ...ends.map(({ x, y }) => `M${x} ${bar}V${y}`),
      ].join(""),
      dashed,
    });
  }
  return lines;
}
