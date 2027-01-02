import { expect, test } from "vitest";
import { applyMoves, faceOf, SOLVED, STICKERS, type Cube, type Vector } from "./cube";
import {
  AB_PERM,
  ALIGN_EDGES,
  BEGINNER_STEPS,
  INSERT_LEFT,
  INSERT_RIGHT,
  movesOf,
  SEXY,
  startOf,
  YELLOW_CROSS,
} from "./cubeBeginner";

const play = (cube: Cube, moves: string) => applyMoves(cube, moves.split(" ").filter(Boolean));
const TURNS = ["", "U", "U2", "U'"];
const HOLDS = ["", "y", "y2", "y'"];

/** The color at a place, and the color of the center of that side. */
const color = (cube: Cube, place: number) => faceOf(cube[place]);
const center = (cube: Cube, place: number) => color(cube, Math.floor(place / 9) * 9 + 4);
const matches = (cube: Cube, place: number) => color(cube, place) === center(cube, place);

const placesOf = (...position: Vector) =>
  STICKERS.flatMap((sticker, place) =>
    sticker.position.every((value, index) => value === position[index]) ? [place] : [],
  );
const isIn = (cube: Cube, ...position: Vector) =>
  placesOf(...position).every((place) => matches(cube, place));

const isLayerDone = (cube: Cube, y: number) =>
  STICKERS.every(({ position }, place) => position[1] !== y || matches(cube, place));
const isSolved = (cube: Cube) => SOLVED.every((place) => matches(cube, place));

const placeAt = (position: Vector, normal: Vector) =>
  placesOf(...position).find((place) =>
    STICKERS[place].normal.every((value, index) => value === normal[index]),
  ) as number;

const UP: Vector = [0, 1, 0];
/** Yellow on the top of the back, right, front and left edge. */
const yellowEdges = (cube: Cube) => [1, 5, 7, 3].map((place) => color(cube, place) === "U");
/** Places on the sides of the back, right, front and left edge. */
const EDGE_SIDES = [46, 10, 19, 37];
const YELLOW_CORNERS = [0, 2, 6, 8];

/** Holds or turns the cube so that something is true. */
function find(cube: Cube, ways: string[], test: (cube: Cube) => boolean) {
  for (const way of ways) {
    const next = play(cube, way);
    if (test(next)) return next;
  }
  return null;
}
const HOLDS_AND_TURNS = HOLDS.flatMap((hold) => TURNS.map((turn) => `${hold} ${turn}`));

function repeat(cube: Cube, limit: number, isDone: (cube: Cube) => boolean, step: (cube: Cube) => Cube) {
  let current = cube;
  for (let round = 0; !isDone(current); round += 1) {
    if (round === limit) throw new Error("This takes too long");
    current = step(current);
  }
  return current;
}

const SLOT = [1, -1, 1] as const;
const FRONT_RIGHT = [1, 0, 1] as const;
/** Whether the piece here has the colors of the place at the front right. */
function belongsBelow(cube: Cube) {
  const colors = placesOf(1, 1, 1).map((place) => color(cube, place));
  const goal = placesOf(...SLOT).map((place) => center(cube, place));
  return goal.every((face) => colors.includes(face));
}

const firstLayer = (cube: Cube) =>
  repeat(cube, 12, (now) => isLayerDone(now, -1), (now) => {
    const above = find(now, HOLDS_AND_TURNS, belongsBelow);
    if (above) return repeat(above, 5, (next) => isIn(next, ...SLOT), (next) => play(next, SEXY));
    const stuck = find(now, HOLDS, (next) => !isIn(next, ...SLOT));
    return play(stuck as Cube, SEXY);
  });

const secondLayer = (cube: Cube) =>
  repeat(cube, 12, (now) => isLayerDone(now, 0), (now) => {
    // The edge is at the back, with its top color in front.
    const ready = (side: number) => (next: Cube) =>
      color(next, 1) === center(next, 22) && color(next, 46) === center(next, side);
    const right = find(now, HOLDS_AND_TURNS, ready(13));
    if (right) return play(right, INSERT_RIGHT);
    const left = find(now, HOLDS_AND_TURNS, ready(40));
    if (left) return play(left, INSERT_LEFT);
    const stuck = find(now, HOLDS, (next) => !isIn(next, ...FRONT_RIGHT));
    return play(stuck as Cube, INSERT_RIGHT);
  });

const yellowCross = (cube: Cube) =>
  repeat(cube, 3, (now) => yellowEdges(now).every(Boolean), (now) => {
    const held = find(now, HOLDS, (next) => {
      const [back, right, , left] = yellowEdges(next);
      return left && (right || back);
    });
    return play(held ?? now, YELLOW_CROSS);
  });

const edgesMatch = (cube: Cube) => EDGE_SIDES.map((place) => matches(cube, place));
const turnTop = (cube: Cube) =>
  find(cube, TURNS, (now) => edgesMatch(now).every(Boolean));

const alignEdges = (cube: Cube) =>
  turnTop(
    repeat(cube, 2, (now) => !!turnTop(now), (now) => {
      const held = find(now, HOLDS_AND_TURNS, (next) => {
        const [back, right] = edgesMatch(next);
        return back && right;
      });
      return play(held ?? now, ALIGN_EDGES);
    }),
  ) as Cube;

/** Where the yellow of the top layer is. */
const yellowOf = (cube: Cube) =>
  STICKERS.flatMap(({ position }, place) =>
    position[1] === 1 && color(cube, place) === "U" ? [place] : [],
  ).join();

const yellowCorners = (cube: Cube) =>
  turnTop(
    repeat(
      cube,
      2,
      (now) => YELLOW_CORNERS.every((place) => color(now, place) === "U"),
      (now) => {
        for (const demo of BEGINNER_STEPS[5].demos) {
          const held = find(now, HOLDS, (next) => yellowOf(next) === yellowOf(startOf(demo)));
          if (held) return play(held, demo.moves);
        }
        throw new Error("There is no case for this");
      },
    ),
  ) as Cube;

const lastCorners = (cube: Cube) =>
  repeat(cube, 3, isSolved, (now) =>
    play(find(now, HOLDS, (next) => isIn(next, -1, 1, 1)) ?? now, AB_PERM),
  );

/** Random numbers that are the same in each run. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

test("the instructions solve any cube with a white cross", () => {
  const random = seeded(3);
  const pick = <T,>(all: T[]) => all[Math.floor(random() * all.length)];
  for (let round = 0; round < 500; round += 1) {
    let cube: Cube = SOLVED;
    // These mix up everything except the cross.
    for (let count = 0; count < 30; count += 1) {
      cube = play(cube, `${pick(HOLDS)} ${pick(TURNS)} ${pick([SEXY, INSERT_RIGHT, YELLOW_CROSS])}`);
    }
    cube = alignEdges(yellowCross(secondLayer(firstLayer(cube))));
    expect(isLayerDone(cube, 0)).toBe(true);
    cube = lastCorners(yellowCorners(cube));
    expect(isSolved(cube)).toBe(true);
  }
});

test("each demo starts unsolved, and shows the difference", () => {
  for (const { demos, shows } of BEGINNER_STEPS) {
    for (const demo of demos) {
      const start = startOf(demo);
      expect(play(applyMoves(start, movesOf(demo)), demo.then ?? "")).toEqual(SOLVED);
      const looks = (cube: Cube) => cube.map((sticker) => (shows(sticker) ? faceOf(sticker) : ""));
      expect(looks(start), demo.label).not.toEqual(looks(SOLVED));
    }
  }
});

test("the demos start as their labels say", () => {
  const starts = (step: number) => BEGINNER_STEPS[step].demos.map(startOf);
  // The corner above the front right place, and where its white points.
  const [right, top, front] = starts(1);
  expect(color(right, placeAt([1, 1, 1], [1, 0, 0]))).toBe("D");
  expect(color(top, placeAt([1, 1, 1], UP))).toBe("D");
  expect(color(front, placeAt([1, 1, 1], [0, 0, 1]))).toBe("D");
  const [line, angle, dot] = starts(3).map(yellowEdges);
  expect(line).toEqual([false, true, false, true]);
  expect(angle).toEqual([true, false, false, true]);
  expect(dot).toEqual([false, false, false, false]);
  expect(edgesMatch(starts(4)[0])).toEqual([true, true, false, false]);
});

test("the yellow corner cases become a fish, and the fish is solved", () => {
  const count = (cube: Cube) => YELLOW_CORNERS.filter((place) => color(cube, place) === "U").length;
  const counts = BEGINNER_STEPS[5].demos.map((demo) => {
    const start = startOf(demo);
    return [count(start), count(applyMoves(start, movesOf(demo)))];
  });
  expect(counts).toEqual([[0, 1], [0, 1], [2, 1], [2, 1], [2, 1], [1, 4], [1, 4]]);
});
