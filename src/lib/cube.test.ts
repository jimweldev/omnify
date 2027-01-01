import { expect, test } from "vitest";
import {
  applyMoves,
  goalOf,
  held,
  invert,
  isSolved,
  parse,
  randomScramble,
  simplify,
  SOLVED,
  STICKERS,
  turnToward,
  faceOf,
  type Cube,
} from "./cube";
import { CASES, EDGE_CASES, setupOf, type Stage } from "./cubeCases";
import { progressOf, solve } from "./cubeSolver";

const play = (text: string, cube: Cube = SOLVED) => applyMoves(cube, parse(text));
const repeat = (text: string, times: number) => play(Array(times).fill(text).join(" "));
const AUF = ["", "U", "U2", "U'"];
const of = (stage: Stage) => CASES.filter((item) => item.stage === stage);

test("turns like a real cube", () => {
  expect(repeat("R U R' U'", 6)).toEqual(SOLVED);
  expect(repeat("R U R' U'", 3)).not.toEqual(SOLVED);
  expect(repeat("R U", 105)).toEqual(SOLVED);
  expect(repeat("R U", 63)).not.toEqual(SOLVED);
  expect(play("r")).toEqual(play("L x"));
  expect(play("M")).toEqual(play("L' R x'"));
  expect(play("E")).toEqual(play("D' U y'"));
  expect(play("S")).toEqual(play("F' B z"));
  // R takes the front to the top, and U takes the front to the left.
  expect(faceOf(play("R")[8])).toBe("F");
  expect(faceOf(play("U")[36])).toBe("F");
  expect(faceOf(play("F")[9])).toBe("U");
});

test("knows when it is solved, however it is held", () => {
  expect(isSolved(play("x y2"))).toBe(true);
  expect(isSolved(play("R"))).toBe(false);
  const moves = randomScramble();
  expect(moves).toHaveLength(20);
  expect(applyMoves(applyMoves(SOLVED, moves), invert(moves))).toEqual(SOLVED);
});

test("joins turns", () => {
  expect(simplify(parse("U U2 R R' U' U2 F"))).toEqual(["F"]);
  expect(simplify(parse("R U2 U' R'"))).toEqual(["R", "U", "R'"]);
});

test("turns the layer that is dragged", () => {
  // The front, on the right: up is R, and the top row to the left is U.
  expect(turnToward([1, 0, 1], [0, 0, 1], [0, 1, 0])).toBe("R");
  expect(turnToward([0, 1, 1], [0, 0, 1], [-1, 0, 0])).toBe("U");
  expect(turnToward([1, 1, 0], [0, 1, 0], [0, 0, -1])).toBe("R");
  expect(turnToward([0, 1, 1], [0, 1, 0], [1, 0, 0])).toBe("F");
  expect(turnToward([0, 0, 1], [0, 0, 1], [0, -1, 0])).toBe("M");
});

const top = STICKERS.flatMap(({ position }, place) => (position[1] === 1 ? [place] : []));
const pair = (place: number) => {
  const [x, y, z] = STICKERS[place].position;
  return y < 1 && x === 1 && z === 1;
};

test("F2L cases are all 41, and each only touches its slot and the top", () => {
  const cases = of("F2L");
  expect(cases).toHaveLength(41);
  const seen = new Set<string>();
  for (const item of cases) {
    const cube = setupOf(item);
    for (const [place, sticker] of cube.entries()) {
      if (!top.includes(place) && !pair(place)) expect(sticker).toBe(place);
    }
    expect(play(item.algorithm, cube)).toEqual(SOLVED);
    const look = (turn: string) => {
      const turned = play(turn, cube);
      return SOLVED.filter(pair).map((sticker) => turned.indexOf(sticker)).join();
    };
    seen.add(AUF.map(look).sort()[0]);
  }
  expect(seen.size).toBe(41);
});

/** What the top looks like, the same for each way to turn it. */
const looks = (cube: Cube, draw: (turned: Cube) => string) =>
  AUF.map((turn) => draw(play(turn, cube))).sort()[0];

test("OLL cases are all 57", () => {
  const cases = of("OLL");
  expect(cases).toHaveLength(57);
  const seen = new Map<string, string>();
  const yellowEdges: Record<string, number> = { Dot: 0, Cross: 4, "Corners done": 2 };
  for (const item of cases) {
    const cube = setupOf(item);
    const goal = goalOf(cube);
    expect(goal).toEqual(SOLVED);
    cube.forEach((sticker, place) => {
      if (!top.includes(place)) expect(sticker, item.id).toBe(place);
    });
    const look = looks(cube, (turned) => top.map((place) => Number(faceOf(turned[place]) === "U")).join(""));
    expect(seen.get(look), item.id).toBeUndefined();
    seen.set(look, item.id);
    const edges = [1, 3, 5, 7].filter((place) => faceOf(cube[place]) === "U").length;
    const corners = [0, 2, 6, 8].filter((place) => faceOf(cube[place]) === "U").length;
    expect(edges, item.id).toBe(yellowEdges[item.group] ?? 2);
    expect(corners === 4, item.id).toBe(item.group === "Corners done" || item.id === "OLL 20");
  }
});

test("PLL cases are all 21", () => {
  const cases = of("PLL");
  expect(cases).toHaveLength(21);
  const seen = new Map<string, string>();
  for (const item of cases) {
    const cube = setupOf(item);
    expect(goalOf(cube), item.id).toEqual(SOLVED);
    cube.forEach((sticker, place) => {
      if (!top.includes(place) || place < 9) expect(faceOf(sticker), item.id).toBe(faceOf(place));
    });
    expect(isSolved(play(item.algorithm, cube)), item.id).toBe(true);
    // The same case can be held and turned in 16 ways.
    const conjugates = ["", "y", "y2", "y'"].flatMap((hold) =>
      AUF.map((turn) => {
        const turned = play(turn, held(applyMoves(play(hold), invert(parse(item.algorithm)))));
        return held(turned).join();
      }),
    );
    const key = conjugates.sort()[0];
    expect(seen.get(key), item.id).toBeUndefined();
    seen.set(key, item.id);
  }
});

test("PLL cases only move the pieces they are about", () => {
  const moved = (item: (typeof CASES)[number]) =>
    setupOf(item).slice(0, 9).filter((sticker, place) => sticker !== place).length;
  const counts: Record<string, number> = { A: 3, U: 3, G: 6 };
  for (const item of of("PLL")) expect(moved(item), item.id).toBe(counts[item.id[0]] ?? 4);
});

test("the yellow cross algorithms turn the edges", () => {
  const counts = EDGE_CASES.map((item) => {
    const cube = setupOf(item);
    return [1, 3, 5, 7].filter((place) => faceOf(cube[place]) === "U");
  });
  expect(counts).toEqual([[3, 5], [1, 3], []]);
});

/** Random numbers that are the same in each run. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

test.each([true, false])("solves any cube step by step, two-look: %s", (twoLook) => {
  const random = seeded(7);
  const used = new Set<string>();
  const lengths: number[] = [];
  for (let round = 0; round < 150; round += 1) {
    const start = applyMoves(play(["", "x", "z'", "x2 y"][round % 4]), randomScramble(random));
    const steps = solve(start, twoLook);
    let cube = start;
    for (const { moves, caseId } of steps) {
      cube = applyMoves(cube, moves);
      if (caseId) used.add(caseId);
    }
    expect(isSolved(cube)).toBe(true);
    expect(progressOf(cube)).toEqual({ cross: true, pairs: 4, oriented: true, solved: true });
    lengths.push(steps.flatMap(({ moves }) => moves).length);
  }
  expect(Math.max(...lengths)).toBeLessThan(140);
  expect(used.size).toBeGreaterThan(twoLook ? 40 : 90);
});

test("sees how far a cube is", () => {
  expect(progressOf(play("R U R' U'"))).toMatchObject({ cross: true, pairs: 3, oriented: false });
  expect(progressOf(play("F R U R' U' F'"))).toMatchObject({ pairs: 4, oriented: false });
  expect(progressOf(play("M2 U M2 U2 M2 U M2"))).toEqual({
    cross: true,
    pairs: 4,
    oriented: true,
    solved: false,
  });
  expect(solve(SOLVED, false)).toEqual([]);
  expect(solve(play("U"), false)).toHaveLength(1);
});
