import { expect, test } from "vitest";
import { BOT_GROUPS, chooseMove, searchFor, thinkingTime } from "./chessBots";
import type { Line } from "./chessEngine";

const line = (move: string, cp: number | null, mate: number | null = null): Line => ({
  move,
  cp,
  mate,
});
/** The same numbers in every run. */
function dice(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

test("has bots from 250 to 3200, from weak to strong", () => {
  const bots = BOT_GROUPS.flatMap(({ bots }) => bots);
  const ratings = bots.map(({ rating }) => rating);
  expect(ratings).toEqual([...ratings].sort((a, b) => a - b));
  expect([ratings[0], ratings[ratings.length - 1]]).toEqual([250, 3200]);
  expect(new Set(bots.map(({ id }) => id)).size).toBe(bots.length);
});

test("has a picture of every bot", () => {
  const pictures = Object.keys(import.meta.glob("../assets/bots/*.webp"));
  const ids = BOT_GROUPS.flatMap(({ bots }) => bots.map(({ id }) => `../assets/bots/${id}.webp`));
  expect(pictures.sort()).toEqual(ids.sort());
});

test("limits the engine only as far as it can go", () => {
  expect(searchFor(1000, [], null).elo).toBeNull();
  expect(searchFor(1450, [], null).elo).toBe(1450);
  expect(searchFor(3200, [], null)).toMatchObject({ elo: null, lines: 1 });
  // Hurries when the clock is running out.
  expect(searchFor(3200, [], 4000).millis).toBe(100);
  expect(searchFor(3200, [], 0).millis).toBe(20);
});

test("weaker bots miss the best move more often", () => {
  const lines = [line("d1h5", null, 1), line("a2a3", 20), line("g1f3", 40), line("b2b4", -300)];
  const found = { best: "d1h5", lines };
  const hits = (rating: number) => {
    const random = dice();
    return Array.from({ length: 400 }, () => chooseMove(rating, found, undefined, random)).filter(
      (move) => move === "d1h5",
    ).length;
  };
  expect(hits(250)).toBeLessThan(380);
  expect(hits(250)).toBeGreaterThan(200);
  expect(hits(1300)).toBe(400);
});

test("strong bots play what the engine says", () => {
  const found = { best: "a2a3", lines: [line("g1f3", 40)] };
  expect(chooseMove(1900, found)).toBe("a2a3");
  expect(chooseMove(400, { best: null, lines: [] })).toBeNull();
});

test("thinks for less time on a short clock", () => {
  expect(thinkingTime(null, () => 0.5)).toBe(1000);
  expect(thinkingTime(8000, () => 0.5)).toBe(200);
});
