import { expect, test, vi } from "vitest";
import type { Game } from "./chess";
import { accuracyOf, evaluate, formatEvaluation, gradesOf, review } from "./chessReview";

const searchMove = vi.hoisted(() => vi.fn());
vi.mock("./chessEngine", () => ({ searchMove }));

const game: Game = {
  id: "1",
  white: "You",
  black: "Pip (250)",
  base: null,
  increment: 0,
  moves: "f3 e5 g4 Qh4#".split(" "),
  outcome: { result: "0-1", reason: "checkmate" },
  ms: { w: 0, b: 0 },
  clocks: [],
  createdAt: "2027-01-02T10:00:00",
  bot: { id: "pip", color: "b" },
  review: null,
};
const found = (best: string, cp: number | null, mate: number | null = null) => ({
  best,
  lines: [{ move: best, cp, mate }],
});

test("sees every score from White's side", () => {
  expect(evaluate(found("e7e5", 50), "b")).toMatchObject({ cp: -50, mate: null });
  expect(evaluate(found("d8h4", null, 1), "b")).toMatchObject({ cp: null, mate: -1, chance: 0 });
  expect(evaluate(found("e2e4", 0), "w").chance).toBe(50);
});

test("reviews a game", async () => {
  searchMove
    .mockResolvedValueOnce(found("e2e4", 30))
    .mockResolvedValueOnce(found("e7e5", 80))
    .mockResolvedValueOnce(found("g2g3", -80))
    .mockResolvedValueOnce(found("d8h4", null, 1));
  const evaluations = await review(game, () => {}, () => true);
  // The mate at the end isn't searched.
  expect(searchMove).toHaveBeenCalledTimes(4);
  expect(evaluations).toHaveLength(5);
  if (!evaluations) return;
  expect(evaluations[4]).toMatchObject({ mate: 0, chance: 0 });
  expect(gradesOf(game, evaluations)).toEqual(["mistake", "best", "blunder", "best"]);
  expect(accuracyOf(evaluations, "b")).toBeCloseTo(100, 0);
  expect(accuracyOf(evaluations, "w")).toBeLessThan(60);
});

test("stops when it isn't wanted", async () => {
  expect(await review(game, () => {}, () => false)).toBeNull();
});

test("writes evaluations", () => {
  const text = (cp: number | null, mate: number | null = null) =>
    formatEvaluation({ cp, mate, best: null, chance: 50, second: null });
  expect([text(132), text(-41), text(-3), text(0)]).toEqual(["+1.3", "-0.4", "0.0", "0.0"]);
  expect([text(null, 3), text(null, -2), text(null, 0)]).toEqual(["M3", "-M2", "#"]);
});
