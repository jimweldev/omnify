/** The faces: up, right, front, down, left and back. */
export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
export type Face = (typeof FACES)[number];
/** Right, up and toward you. */
export type Vector = readonly [number, number, number];

export interface Sticker {
  face: Face;
  /** Which of the 27 small cubes it is on, from -1 to 1. */
  position: Vector;
  /** Where it points. */
  normal: Vector;
}

/**
 * Which sticker is in each of the 54 places. A sticker is the number of the place where it
 * belongs, so a solved cube counts from 0 to 53. Each face has 9 places, in the order of FACES.
 */
export type Cube = readonly number[];

const PLACES: Record<Face, { normal: Vector; at: (row: number, column: number) => Vector }> = {
  U: { normal: [0, 1, 0], at: (row, column) => [column, 1, row] },
  R: { normal: [1, 0, 0], at: (row, column) => [1, -row, -column] },
  F: { normal: [0, 0, 1], at: (row, column) => [column, -row, 1] },
  D: { normal: [0, -1, 0], at: (row, column) => [column, -1, -row] },
  L: { normal: [-1, 0, 0], at: (row, column) => [-1, -row, column] },
  B: { normal: [0, 0, -1], at: (row, column) => [-column, -row, -1] },
};

export const STICKERS: Sticker[] = FACES.flatMap((face) =>
  [-1, 0, 1].flatMap((row) =>
    [-1, 0, 1].map((column) => ({
      face,
      position: PLACES[face].at(row, column),
      normal: PLACES[face].normal,
    })),
  ),
);

export const SOLVED: Cube = STICKERS.map((_, index) => index);
export const faceOf = (sticker: number) => FACES[Math.floor(sticker / 9)];

/** The axis a move turns around, its layers, and its direction seen from the positive side. */
interface Turn {
  axis: 0 | 1 | 2;
  layers: number[];
  clockwise: boolean;
}

const TURNS: Record<string, Turn> = {
  R: { axis: 0, layers: [1], clockwise: true },
  L: { axis: 0, layers: [-1], clockwise: false },
  M: { axis: 0, layers: [0], clockwise: false },
  r: { axis: 0, layers: [0, 1], clockwise: true },
  l: { axis: 0, layers: [-1, 0], clockwise: false },
  x: { axis: 0, layers: [-1, 0, 1], clockwise: true },
  U: { axis: 1, layers: [1], clockwise: true },
  D: { axis: 1, layers: [-1], clockwise: false },
  E: { axis: 1, layers: [0], clockwise: false },
  u: { axis: 1, layers: [0, 1], clockwise: true },
  d: { axis: 1, layers: [-1, 0], clockwise: false },
  y: { axis: 1, layers: [-1, 0, 1], clockwise: true },
  F: { axis: 2, layers: [1], clockwise: true },
  B: { axis: 2, layers: [-1], clockwise: false },
  S: { axis: 2, layers: [0], clockwise: true },
  f: { axis: 2, layers: [0, 1], clockwise: true },
  b: { axis: 2, layers: [-1, 0], clockwise: false },
  z: { axis: 2, layers: [-1, 0, 1], clockwise: true },
};

const same = (a: Vector, b: Vector) => a.every((value, index) => value === b[index]);

/** A quarter turn, clockwise when looking at the positive side of the axis. */
function rotate([x, y, z]: Vector, axis: number): Vector {
  if (axis === 0) return [x, z, -y];
  if (axis === 1) return [-z, y, x];
  return [y, -x, z];
}

/** How many quarter turns clockwise, from 1 to 3. */
const AMOUNT: Record<string, number> = { "": 1, "2": 2, "2'": 2, "'": 3 };

export interface MoveInfo extends Turn {
  base: string;
  amount: number;
}

export function readMove(move: string): MoveInfo {
  const base = move[0];
  const turn = TURNS[base];
  const amount = AMOUNT[move.slice(1)];
  if (!turn || !amount) throw new Error(`Unknown move: ${move}`);
  return { ...turn, base, amount };
}

/** For each place, the place its sticker comes from. */
const tables = new Map<string, number[]>();
function tableOf(move: string) {
  const known = tables.get(move);
  if (known) return known;
  const { axis, layers, clockwise, amount } = readMove(move);
  const quarters = clockwise ? amount : 4 - amount;
  const table = [...SOLVED];
  STICKERS.forEach(({ position, normal }, from) => {
    if (!layers.includes(position[axis])) return;
    let place = position;
    let points = normal;
    for (let turn = 0; turn < quarters; turn += 1) {
      place = rotate(place, axis);
      points = rotate(points, axis);
    }
    const to = STICKERS.findIndex((other) => same(other.position, place) && same(other.normal, points));
    table[to] = from;
  });
  tables.set(move, table);
  return table;
}

export const applyMoves = (cube: Cube, moves: string[]) =>
  moves.reduce<Cube>((current, move) => tableOf(move).map((from) => current[from]), cube);

/** Splits "(R U R' U') R2" into its moves. */
export const parse = (algorithm: string) =>
  algorithm.replace(/[()]/g, " ").split(/\s+/).filter(Boolean);

const write = (base: string, amount: number) => base + ["", "", "2", "'"][amount];

export const invertMove = (move: string) => {
  const { base, amount } = readMove(move);
  return write(base, 4 - amount);
};
export const invert = (moves: string[]) => moves.map(invertMove).reverse();

/** Joins turns of the same layer that follow each other, such as U U2 to U'. */
export function simplify(moves: string[]) {
  const result: string[] = [];
  for (const move of moves) {
    const last = result[result.length - 1];
    if (last?.[0] !== move[0]) {
      result.push(move);
      continue;
    }
    result.pop();
    const amount = (readMove(last).amount + readMove(move).amount) % 4;
    if (amount) result.push(write(move[0], amount));
  }
  return result;
}

const CENTERS = [4, 13, 22, 31, 40, 49];

/** A solved cube for each of the 24 ways to hold it, by its centers. */
const HELD = new Map<string, Cube>();
for (const first of ["", "x", "x2", "x'", "z", "z'"]) {
  for (const second of ["", "y", "y2", "y'"]) {
    const cube = applyMoves(SOLVED, parse(`${first} ${second}`));
    HELD.set(CENTERS.map((center) => cube[center]).join(), cube);
  }
}

/** What the cube would look like solved, held the same way. */
export const goalOf = (cube: Cube) =>
  HELD.get(CENTERS.map((center) => cube[center]).join()) as Cube;

/** The same cube as if it was held with yellow on top and green in front. */
export function held(cube: Cube): Cube {
  const goal = goalOf(cube);
  return cube.map((sticker) => goal.indexOf(sticker));
}

export function isSolved(cube: Cube) {
  const goal = goalOf(cube);
  return cube.every((sticker, place) => sticker === goal[place]);
}

/** The place at a position that points somewhere. */
export const placeAt = (position: Vector, normal: Vector) =>
  STICKERS.findIndex((other) => same(other.position, position) && same(other.normal, normal));

const SCRAMBLE_LENGTH = 20;

/** Random turns, never two of the same face in a row, or three of opposite faces. */
export function randomScramble(random = Math.random) {
  const moves: string[] = [];
  while (moves.length < SCRAMBLE_LENGTH) {
    const face = FACES[Math.floor(random() * 6)];
    const last = moves[moves.length - 1]?.[0];
    const before = moves[moves.length - 2]?.[0];
    const axis = TURNS[face].axis;
    if (face === last || (face === before && TURNS[last].axis === axis)) continue;
    moves.push(write(face, 1 + Math.floor(random() * 3)));
  }
  return moves;
}

/** The layer turn that moves a sticker of a small cube along its face, for turning by dragging. */
export function turnToward(position: Vector, normal: Vector, direction: Vector) {
  // Turning around the axis that is square to both takes the sticker that way.
  const around: Vector = [
    normal[1] * direction[2] - normal[2] * direction[1],
    normal[2] * direction[0] - normal[0] * direction[2],
    normal[0] * direction[1] - normal[1] * direction[0],
  ];
  const axis = around.findIndex((value) => value !== 0);
  const clockwise = around[axis] < 0;
  const layer = position[axis];
  const base = [
    ["L", "M", "R"],
    ["D", "E", "U"],
    ["B", "S", "F"],
  ][axis][layer + 1];
  return TURNS[base].clockwise === clockwise ? base : `${base}'`;
}
