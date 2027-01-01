import {
  applyMoves,
  faceOf,
  goalOf,
  held,
  isSolved,
  parse,
  placeAt,
  simplify,
  SOLVED,
  STICKERS,
  type Cube,
  type Vector,
} from "./cube";
import { CASES, TWO_LOOK, type Case } from "./cubeCases";

export type StepStage = "Hold" | "Cross" | "F2L" | "OLL" | "PLL";

export interface Step {
  stage: StepStage;
  title: string;
  /** What to look for and do. */
  text: string;
  moves: string[];
  /** The case it uses, to read more about it. */
  caseId?: string;
}

export interface Progress {
  cross: boolean;
  /** How many of the four pairs are in their slots. Only counted once the cross is done. */
  pairs: number;
  /** All of the top is yellow. */
  oriented: boolean;
  solved: boolean;
}

const COLOR: Record<string, string> = {
  U: "yellow",
  R: "orange",
  F: "green",
  D: "white",
  L: "red",
  B: "blue",
};
const TURNS = ["", "U", "U2", "U'"];
const HOLDS = ["", "y", "y'", "y2"];
const WHITE_CENTER = 31;

const isMiddle = (place: number) =>
  STICKERS[place].position.filter((value) => value === 0).length === 2;
const placesWhere = (test: (position: Vector) => boolean) =>
  SOLVED.filter((place) => test(STICKERS[place].position) && !isMiddle(place));

const CROSS = placesWhere(([x, y, z]) => y === -1 && (x === 0 || z === 0));
/** The corner and edge of each slot, as seen from above: front right, back right and so on. */
const SLOTS = [
  [1, 1],
  [1, -1],
  [-1, -1],
  [-1, 1],
].map(([right, front]) => placesWhere(([x, y, z]) => x === right && z === front && y < 1));
const TOP = SOLVED.slice(0, 9);
const TOP_EDGES = [1, 3, 5, 7];
const TOP_CORNERS = placesWhere(([x, y, z]) => y === 1 && x !== 0 && z !== 0);

/** Whether these places are right for how the cube is held. */
const fits = (cube: Cube, goal: Cube, places: number[]) =>
  places.every((place) => cube[place] === goal[place]);
const isYellow = (cube: Cube, places: number[]) =>
  places.every((place) => faceOf(cube[place]) === "U");

const pairsIn = (cube: Cube, goal: Cube) => SLOTS.filter((slot) => fits(cube, goal, slot)).length;

export function progressOf(cube: Cube): Progress {
  const goal = goalOf(cube);
  // The stages only count with white at the bottom.
  const upright = cube[WHITE_CENTER] === WHITE_CENTER;
  const cross = upright && fits(cube, goal, CROSS);
  const pairs = cross ? pairsIn(cube, goal) : 0;
  return { cross, pairs, oriented: pairs === 4 && isYellow(cube, TOP), solved: isSolved(cube) };
}

const FACE_MOVES = ["D", "R", "L", "F", "B", "U"].flatMap((face) => [face, `${face}2`, `${face}'`]);
/** The places of edges, numbered from 0 to 23. */
const EDGES = placesWhere((position) => position.filter((value) => value === 0).length === 1);
const CROSS_EDGES = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const).map(([x, z]) =>
  placeAt([x, -1, z], [0, -1, 0]),
);

/** For each face move, which edge place a sticker goes to. */
const goesTo = FACE_MOVES.map((move) => {
  const moved = applyMoves(SOLVED, [move]);
  return EDGES.map((place) => EDGES.indexOf(moved.indexOf(place)));
});

const pack = (edges: number[]) => edges.reduce((sum, edge) => sum * 24 + edge, 0);

/** The shortest way to make the cross, by looking at every way in order of length. */
function solveCross(cube: Cube): string[] {
  const goal = goalOf(cube);
  const start = pack(CROSS_EDGES.map((place) => EDGES.indexOf(cube.indexOf(goal[place]))));
  const end = pack(CROSS_EDGES.map((place) => EDGES.indexOf(place)));
  const cameFrom = new Int32Array(24 ** 4).fill(-1);
  const cameBy = new Int8Array(24 ** 4);
  cameFrom[start] = start;
  const waiting = [start];
  for (let index = 0; index < waiting.length && cameFrom[end] < 0; index += 1) {
    const from = waiting[index];
    const first = Math.floor(from / 13824);
    const second = Math.floor(from / 576) % 24;
    const third = Math.floor(from / 24) % 24;
    const fourth = from % 24;
    for (let move = 0; move < goesTo.length; move += 1) {
      const to = goesTo[move];
      const key = ((to[first] * 24 + to[second]) * 24 + to[third]) * 24 + to[fourth];
      if (cameFrom[key] >= 0) continue;
      cameFrom[key] = from;
      cameBy[key] = move;
      waiting.push(key);
    }
  }
  const moves: string[] = [];
  for (let at = end; at !== start; at = cameFrom[at]) moves.unshift(FACE_MOVES[cameBy[at]]);
  return moves;
}

/** Algorithms as one step, since trying them move by move takes long. */
const algorithms = new Map<string, Cube>();
function runCase(cube: Cube, { algorithm }: Case): Cube {
  let whole = algorithms.get(algorithm);
  if (!whole) {
    whole = applyMoves(SOLVED, parse(algorithm));
    algorithms.set(algorithm, whole);
  }
  return whole.map((from) => cube[from]);
}

interface Found {
  moves: string[];
  item: Case;
}

/** The shortest case that works, after turning the top first. */
function findCase(
  cube: Cube,
  items: Case[],
  done: (after: Cube) => boolean,
  holds = [""],
): Found | null {
  let best: Found | null = null;
  for (const hold of holds) {
    for (const turn of TURNS) {
      const ready = applyMoves(cube, parse(`${hold} ${turn}`));
      for (const item of items) {
        if (!done(runCase(ready, item))) continue;
        const moves = simplify(parse(`${hold} ${turn} ${item.algorithm}`));
        if (!best || moves.length < best.moves.length) best = { moves, item };
      }
    }
  }
  return best;
}

const F2L_CASES = CASES.filter(({ stage }) => stage === "F2L");
const OLL_CASES = CASES.filter(({ stage }) => stage === "OLL");
const PLL_CASES = CASES.filter(({ stage }) => stage === "PLL");

function findPair(cube: Cube) {
  const before = pairsIn(cube, goalOf(cube));
  // Every algorithm keeps the other slots, so one more pair is always the one in front.
  return findCase(
    cube,
    F2L_CASES,
    (after) => pairsIn(after, goalOf(after)) > before,
    HOLDS,
  );
}

/** Takes a pair out of a slot where it doesn't belong, so that another pair can be solved. */
function freePair(cube: Cube) {
  let waiting: { cube: Cube; moves: string[] }[] = [{ cube, moves: [] }];
  const pairs = pairsIn(cube, goalOf(cube));
  for (let depth = 0; depth < 3; depth += 1) {
    const next: typeof waiting = [];
    let best: string[] | null = null;
    for (const option of waiting) {
      for (const hold of HOLDS) {
        for (const turn of TURNS) {
          const moves = simplify([...option.moves, ...parse(`${hold} ${turn} R U R'`)]);
          const after = applyMoves(cube, moves);
          if (pairsIn(after, goalOf(after)) < pairs) continue;
          next.push({ cube: after, moves });
          if ((!best || moves.length < best.length) && findPair(after)) best = moves;
        }
      }
    }
    if (best) return best;
    waiting = next;
  }
  return null;
}

/** The colors of the slot in front on the right, such as "green and orange". */
function slotColors(cube: Cube) {
  const goal = goalOf(cube);
  const front = COLOR[faceOf(goal[placeAt([1, 0, 1], [0, 0, 1])])];
  const right = COLOR[faceOf(goal[placeAt([1, 0, 1], [1, 0, 0])])];
  return `${front} and ${right}`;
}

/** Solves a cube the way the lessons teach it, one explained step at a time. */
export function solve(start: Cube, twoLook: boolean): Step[] {
  const steps: Step[] = [];
  let cube = start;
  const add = (step: Step) => {
    if (!step.moves.length) return;
    steps.push(step);
    cube = applyMoves(cube, step.moves);
  };
  if (isSolved(cube)) return [];

  if (cube[WHITE_CENTER] !== WHITE_CENTER) {
    const moves = [["x"], ["x'"], ["x2"], ["z"], ["z'"]].find(
      (turn) => applyMoves(cube, turn)[WHITE_CENTER] === WHITE_CENTER,
    );
    add({
      stage: "Hold",
      title: "Hold it with white at the bottom",
      text: "The white center goes down and the yellow center up. It stays that way.",
      moves: moves ?? [],
    });
  }

  add({
    stage: "Cross",
    title: "Make the white cross",
    text: "Put the four white edges around the white center, each next to the center of its other color.",
    moves: solveCross(cube),
  });

  while (pairsIn(cube, goalOf(cube)) < 4) {
    const found = findPair(cube);
    if (!found) {
      add({
        stage: "F2L",
        title: "Free a pair",
        text: "A corner or edge is in the wrong slot. Take it out to the top first.",
        moves: freePair(cube) ?? [],
      });
      continue;
    }
    const after = applyMoves(cube, found.moves);
    const number = pairsIn(after, goalOf(after));
    add({
      stage: "F2L",
      title: `Pair ${number} of 4: ${slotColors(after)}`,
      text: "Turn the slot to the front right, then join the corner and edge and put them in.",
      moves: found.moves,
      caseId: found.item.id,
    });
  }

  const lastLayer = (
    stage: StepStage,
    title: (item: Case) => string,
    text: string,
    items: Case[],
    done: (after: Cube) => boolean,
  ) => {
    if (done(cube)) return;
    const found = findCase(cube, items, done);
    if (!found) return;
    add({ stage, title: title(found.item), text, moves: found.moves, caseId: found.item.id });
  };
  const topIsYellow = (after: Cube) => isYellow(held(after), TOP);
  /** Whether turning the top is enough to get these places right. */
  const placed = (places: number[]) => (after: Cube) =>
    TURNS.some((turn) => {
      const turned = applyMoves(after, parse(turn));
      return fits(turned, goalOf(turned), places);
    });
  const TOP_SIDES = placesWhere(([, y]) => y === 1);

  if (twoLook) {
    lastLayer(
      "OLL",
      () => "Make the yellow cross",
      "Only look at the four yellow edges on top, not at the corners.",
      TWO_LOOK.edges,
      (after) => isYellow(held(after), TOP_EDGES),
    );
    lastLayer(
      "OLL",
      ({ id }) => `Make the top yellow: ${id}`,
      "Look at where the yellow of each corner points.",
      TWO_LOOK.orient,
      topIsYellow,
    );
    lastLayer(
      "PLL",
      ({ id }) => `Place the corners: ${id}`,
      "Two corners of the same color on one side go on the left. Without such a side, it is a Y perm.",
      TWO_LOOK.corners,
      (after) => topIsYellow(after) && placed(TOP_CORNERS)(after),
    );
    lastLayer(
      "PLL",
      ({ id }) => `Place the edges: ${id}`,
      "If one side is done, hold it at the back.",
      TWO_LOOK.permute,
      (after) => topIsYellow(after) && placed(TOP_SIDES)(after),
    );
  } else {
    lastLayer("OLL", ({ id }) => id, "Make all of the top yellow.", OLL_CASES, topIsYellow);
    lastLayer(
      "PLL",
      ({ id }) => id,
      "Move the pieces of the top to their places.",
      PLL_CASES,
      (after) => topIsYellow(after) && placed(TOP_SIDES)(after),
    );
  }

  const turn = ["U", "U'", "U2"].find((move) => isSolved(applyMoves(cube, [move])));
  if (turn && !isSolved(cube)) {
    add({
      stage: "PLL",
      title: "Turn the top",
      text: "Line up the top with the rest.",
      moves: [turn],
    });
  }
  return steps;
}
