import { expect, test } from "vitest";
import { toUci } from "./chess";
import { gradeMoves } from "./chessGrades";

/** Not in any opening, and everything is still where it was, except for two pawns and two knights. */
const START = "a3 a6 Nc3 Nc6".split(" ");

/**
 * Grades the last move. Chances are for the side that makes it: before the other side's last move,
 * then before and after this one. `second` is what the second best move leads to.
 */
function gradeLast(
  moves: string[],
  [earlier, before, after]: [number, number, number],
  { best = true, second = before as number | null } = {},
) {
  const white = moves.length % 2 === 1;
  const seen = (chance: number) => (white ? chance : 100 - chance);
  const entry = (chance: number, move: string | null = null, other: number | null = null) => ({
    cp: 0,
    mate: null,
    best: move,
    chance: seen(chance),
    second: other === null ? null : seen(other),
  });
  const evaluations = moves.map(() => entry(earlier));
  evaluations[moves.length - 1] = entry(before, best ? (toUci(moves).pop() ?? null) : "a1a1", second);
  return gradeMoves(moves, [...evaluations, entry(after)]).pop();
}

test("uses chess.com's limits", () => {
  const graded = (loss: number) => gradeLast([...START, "h3"], [50, 50, 50 - loss], { best: false });
  expect([0, 1.9, 2, 5, 10, 20].map(graded)).toEqual([
    "excellent",
    "excellent",
    "good",
    "inaccuracy",
    "mistake",
    "blunder",
  ]);
  expect(gradeLast([...START, "h3"], [50, 50, 50])).toBe("best");
});

test("knows book moves", () => {
  expect(gradeLast(["e4", "e5", "Nf3"], [50, 50, 30], { best: false })).toBe("book");
  expect(gradeLast(["e4", "e5", "a3"], [50, 50, 47], { best: false })).toBe("good");
});

test("calls the only good move great, unless it is easy", () => {
  const only = { second: 50 };
  expect(gradeLast([...START, "e4", "e5", "Nf3"], [60, 75, 75], only)).toBe("great");
  expect(gradeLast([...START, "e4", "e5", "Nf3"], [60, 75, 75], { second: 72 })).toBe("best");
  // Still lost.
  expect(gradeLast([...START, "e4", "e5", "Nf3"], [20, 30, 30], { second: 5 })).toBe("best");
  // Takes back.
  expect(gradeLast("a3 e5 a4 d5 Nf3 e4 Ng1 e3 dxe3".split(" "), [60, 75, 75], only)).toBe("best");
  // Mate.
  expect(gradeLast("f3 e5 g4 Qh4#".split(" "), [60, 100, 100], only)).toBe("best");
  // There was no other move.
  expect(gradeLast([...START, "e4", "e5", "Nf3"], [60, 75, 75], { second: null })).toBe("best");
});

test("calls a good sacrifice brilliant", () => {
  // The bishop takes a pawn that the king defends.
  const gift = "a3 e5 e4 a6 Bc4 b6 Bxf7+".split(" ");
  expect(gradeLast(gift, [60, 70, 70], { second: 60 })).toBe("brilliant");
  // Nearly the best is enough.
  expect(gradeLast(gift, [60, 70, 69], { best: false })).toBe("brilliant");
  // It was won without it, or it is a bad position anyway.
  expect(gradeLast(gift, [95, 97, 97], { second: 95 })).toBe("best");
  expect(gradeLast(gift, [30, 30, 30])).toBe("best");
  expect(gradeLast(gift, [60, 70, 40], { best: false })).toBe("blunder");
  // A knight for a knight is a trade.
  const trade = "a3 Nc6 Nf3 a6 Nd4 b6 Nxc6".split(" ");
  expect(gradeLast(trade, [60, 62, 62], { second: 60 })).toBe("best");
});

test("calls it a miss when a gift isn't taken", () => {
  const moves = [...START, "e4", "e5", "h3"];
  expect(gradeLast(moves, [50, 80, 52], { best: false })).toBe("miss");
  // The other side gave nothing.
  expect(gradeLast(moves, [80, 80, 52], { best: false })).toBe("blunder");
  // It gave away much more than the gift.
  expect(gradeLast(moves, [50, 80, 10], { best: false })).toBe("blunder");
});
