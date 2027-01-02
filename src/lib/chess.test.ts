import { Chess } from "chess.js";
import { expect, test } from "vitest";
import {
  clocksAt,
  formatClock,
  formatSpent,
  materialOf,
  notate,
  replay,
  timesSpent,
  timeoutOf,
  toPgn,
  notateUci,
  toUci,
  type BoardPiece,
  type Color,
  type Game,
  type PieceSymbol,
} from "./chess";
import { openingOf } from "./chessOpenings";
import { renderSound, soundOf, type ChessSound } from "./chessSounds";

const play = (text: string) => replay(text.split(" ").filter(Boolean));
const last = (text: string) => {
  const { positions } = play(text);
  return positions[positions.length - 1];
};
const whereIs = (pieces: BoardPiece[], id: string) => pieces.find((piece) => piece.id === id)?.square;

test("finds checkmate and who won", () => {
  const { outcome, legal, positions } = play("f3 e5 g4 Qh4#");
  expect(outcome).toEqual({ result: "0-1", reason: "checkmate" });
  expect(legal.size).toBe(0);
  expect(positions).toHaveLength(5);
  expect(positions[4].check).toBe("e1");
});

test("follows pieces through castling, en passant and promotion", () => {
  const castled = last("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O");
  expect(whereIs(castled.pieces, "e1")).toBe("g1");
  expect(whereIs(castled.pieces, "h1")).toBe("f1");
  expect(castled.move?.castle).toBe(true);

  const passed = last("e4 a6 e5 d5 exd6");
  expect(whereIs(passed.pieces, "d7")).toBeUndefined();
  expect(whereIs(passed.pieces, "e2")).toBe("d6");
  expect(passed.pieces).toHaveLength(31);

  const moves = "a4 b5 axb5 a6 bxa6 Bb7 a7 h6".split(" ");
  expect(replay(moves).legal.get("a7")).toEqual([{ to: "b8", capture: true, promotion: true }]);
  const promoted = replay([...moves, notate(moves, "a7", "b8", "n") ?? ""]).positions[9];
  expect(promoted.pieces.find(({ id }) => id === "a2")).toMatchObject({ square: "b8", type: "n" });
});

test("refuses moves that aren't allowed", () => {
  expect(notate([], "e2", "e5")).toBeNull();
  expect(notate(["e4"], "d2", "d4")).toBeNull();
});

test("finds draws", () => {
  expect(play("Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1").outcome).toBeNull();
  expect(play("Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8").outcome?.reason).toBe("repetition");
  const stalemate =
    "e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6";
  expect(play(stalemate).outcome).toEqual({ result: "1/2-1/2", reason: "stalemate" });
});

test("only loses on time against someone who could win", () => {
  const pieces = (white: string): BoardPiece[] =>
    [...white].map((type, index) => ({
      id: String(index),
      square: "a1",
      type: type as PieceSymbol,
      color: "w" as Color,
    }));
  expect(timeoutOf(pieces("kp"), "b")).toEqual({ result: "1-0", reason: "timeout" });
  for (const few of ["k", "kn", "kb", "knn"]) {
    expect(timeoutOf(pieces(few), "b").result).toBe("1/2-1/2");
  }
});

test("counts material", () => {
  const { pieces } = last("e4 d5 exd5 Qxd5 Nc3 Qxg2");
  expect(materialOf(pieces, "w")).toEqual({ taken: ["p"], ahead: 0 });
  expect(materialOf(pieces, "b")).toEqual({ taken: ["p", "p"], ahead: 1 });
  // The pawn became a queen, so it wasn't taken.
  const promoted = last("a4 b5 axb5 a6 bxa6 Bb7 a7 h6 axb8=Q").pieces;
  expect(materialOf(promoted, "b").taken).toEqual([]);
  expect(materialOf(promoted, "w")).toEqual({ taken: ["p", "p", "n"], ahead: 13 });
});

test("formats clocks", () => {
  expect(formatClock(600_000)).toBe("10:00");
  expect(formatClock(599_400)).toBe("10:00");
  expect(formatClock(61_000)).toBe("1:01");
  expect(formatClock(19_940)).toBe("0:19.9");
  expect(formatClock(-5)).toBe("0:00.0");
  expect(formatClock(5_400_000)).toBe("1:30:00");
});

test("remembers the clocks", () => {
  const game = { base: 180, increment: 2, clocks: [180_000, 178_000, 175_500] } as Game;
  expect(clocksAt(game, 0)).toEqual({ w: 180_000, b: 180_000 });
  expect(clocksAt(game, 2)).toEqual({ w: 180_000, b: 178_000 });
  expect(clocksAt(game, 3)).toEqual({ w: 175_500, b: 178_000 });
  expect(timesSpent(game)).toEqual([0, 4_000, 6_500]);
  expect([0, 4_230, 59_949, 65_000, 119_600].map(formatSpent)).toEqual([
    "0.0s",
    "4.2s",
    "59.9s",
    "1:05",
    "2:00",
  ]);
});

test("makes sounds that are short, loud enough and not too loud", () => {
  const sounds: [ChessSound, number][] = [
    ["move", 0.15],
    ["capture", 0.2],
    ["castle", 0.3],
    ["check", 0.7],
    ["promote", 0.8],
    ["start", 0.8],
    ["end", 1],
    ["low", 1],
  ];
  for (const [sound, longest] of sounds) {
    const samples = renderSound(sound, 48_000);
    const peak = Math.max(...samples.map(Math.abs));
    expect(samples.length / 48_000).toBeLessThan(longest);
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThan(0.81);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.001);
  }
});

test("gives every kind of move its sound", () => {
  const sounds = { e4: "move", Nxe5: "capture", "O-O-O": "castle", "b8=Q": "promote" };
  for (const [san, sound] of Object.entries(sounds)) expect(soundOf(san)).toBe(sound);
  // A check is more important than how it was given.
  for (const san of ["Qxf7#", "O-O+", "bxa8=N+"]) expect(soundOf(san)).toBe("check");
});

test("translates moves for the engine", () => {
  expect(toUci("e4 d5 exd5 c6 dxc6 a6 cxb7 a5 bxa8=Q".split(" ")).slice(-2)).toEqual([
    "a6a5",
    "b7a8q",
  ]);
  expect(toUci("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O".split(" ")).pop()).toBe("e1g1");
  expect(notateUci(["e4", "e5"], "g1f3")).toBe("Nf3");
});

test("names openings", () => {
  expect(openingOf([])).toBeUndefined();
  expect(openingOf("e4 e5 Nf3 Nc6 Bb5 a6 Ba4".split(" "))).toBe("Ruy Lopez: Morphy Defense");
  expect(openingOf(["a3"])).toBeUndefined();
});

test("writes games other programs can read", () => {
  const game: Game = {
    id: "1",
    white: 'Maya "M"',
    black: "Leo",
    base: 180,
    increment: 2,
    moves: "f3 e5 g4 Qh4#".split(" "),
    outcome: { result: "0-1", reason: "checkmate" },
    ms: { w: 0, b: 0 },
    clocks: [],
    createdAt: "2027-01-02T10:00:00",
    bot: null,
    review: null,
  };
  const chess = new Chess();
  chess.loadPgn(toPgn(game));
  expect(chess.history()).toEqual(game.moves);
  expect(chess.getHeaders()).toMatchObject({
    White: "Maya 'M'",
    Date: "2027.01.02",
    Result: "0-1",
    TimeControl: "180+2",
  });
});
