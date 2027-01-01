import { expect, test } from "vitest";
import { toUci } from "./chess";
import { BOT_GROUPS, chooseMove } from "./chessBots";
import { likings, lineFor, momentOf, openingMove, PERSONALITIES } from "./chessPersonalities";

const IDS = BOT_GROUPS.flatMap(({ bots }) => bots.map(({ id }) => id));
const first = () => 0;

test("gives every bot its own personality", () => {
  expect(Object.keys(PERSONALITIES)).toEqual(IDS);
  const all = Object.values(PERSONALITIES);
  expect(new Set(all.map(({ style }) => style)).size).toBe(IDS.length);
  const lines = all.flatMap(({ says }) => Object.values(says).flat());
  expect(new Set(lines).size).toBe(lines.length);
  for (const line of lines) expect(line.length).toBeLessThanOrEqual(50);
});

test("only has openings that can be played", () => {
  for (const { openings } of Object.values(PERSONALITIES)) {
    for (const opening of openings) expect(() => toUci(opening.split(" "))).not.toThrow();
  }
});

test("follows an opening until the other side leaves it", () => {
  expect(openingMove("amara", ["e4"], first)).toBe("c5");
  expect(openingMove("viktor", "e4 c6 d4".split(" "), first)).toBe("d5");
  expect(openingMove("viktor", "e4 c6 a3".split(" "), first)).toBeNull();
  expect(openingMove("stockfish", [], first)).toBeNull();
});

test("prefers moves it likes when they are as good", () => {
  const moves = ["e4", "e5"];
  const liked = likings("tilly", moves);
  expect(liked.get("d1h5")).toBe(1);
  expect(liked.get("a2a3")).toBe(0);
  const lines = ["a2a3", "d1h5"].map((move) => ({ move, cp: 0, mate: null }));
  // 0.25 makes every error the same.
  expect(chooseMove(400, { best: null, lines }, liked, () => 0.25)).toBe("d1h5");
  expect(likings("viktor", moves).size).toBe(0);
});

test("knows what to talk about", () => {
  const quiet = { check: false, outcome: null };
  expect(momentOf("b", { ...quiet, color: "b", captured: "q" })).toBe("took");
  expect(momentOf("b", { ...quiet, color: "w", captured: "n" })).toBe("lost");
  expect(momentOf("b", { ...quiet, color: "w", captured: "p" })).toBeNull();
  expect(momentOf("b", { color: "w", check: true, outcome: null })).toBe("checked");
  const outcome = { result: "1-0", reason: "checkmate" } as const;
  expect(momentOf("b", { color: "w", check: true, outcome })).toBe("beaten");
  expect(momentOf("w", { color: "w", check: true, outcome })).toBe("won");
});

test("doesn't say the same thing twice in a row", () => {
  const [one, two] = PERSONALITIES.pip.says.took;
  expect(lineFor("pip", "took", one, first)).toBe(two);
  expect(lineFor("pip", "won", PERSONALITIES.pip.says.won[0], first)).not.toBeNull();
});
