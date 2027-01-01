import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import type { Evaluation } from "./chessReview";

export type { Color, PieceSymbol, Square };
export type Result = "1-0" | "0-1" | "1/2-1/2";

export const RESULT_TEXT: Record<Result, string> = {
  "1-0": "1–0",
  "0-1": "0–1",
  "1/2-1/2": "½–½",
};

export const REASONS = {
  checkmate: "by checkmate",
  resignation: "by resignation",
  timeout: "on time",
  stalemate: "by stalemate",
  repetition: "by repetition",
  material: "by insufficient material",
  fifty: "by the 50-move rule",
  agreement: "by agreement",
  timeoutMaterial: "by timeout vs insufficient material",
} as const;
export type Reason = keyof typeof REASONS;

export interface Outcome {
  result: Result;
  reason: Reason;
}

export interface Game {
  id: string;
  white: string;
  black: string;
  /** Seconds on each clock at the start, or null without clocks. */
  base: number | null;
  /** Seconds added after each move. */
  increment: number;
  /** In standard algebraic notation. */
  moves: string[];
  outcome: Outcome | null;
  /** What is left on the clocks, in milliseconds, when the turn started. */
  ms: Record<Color, number>;
  /** What the player had left after each move, in milliseconds. Empty without clocks. */
  clocks: number[];
  /** An ISO date. */
  createdAt: string;
  /** The bot that plays one of the sides, or null for two people. */
  bot: { id: string; color: Color } | null;
  /** What the engine thinks of the start and of the position after each move, once reviewed. */
  review: Evaluation[] | null;
}

export interface BoardPiece {
  /** Where it started, so it stays the same piece when it moves or promotes. */
  id: string;
  square: Square;
  type: PieceSymbol;
  color: Color;
}

export interface Position {
  pieces: BoardPiece[];
  /** The move that led here, or null at the start. */
  move: {
    from: Square;
    to: Square;
    san: string;
    color: Color;
    capture: boolean;
    castle: boolean;
  } | null;
  /** The king who is in check. */
  check: Square | null;
}

export interface Target {
  to: Square;
  capture: boolean;
  promotion: boolean;
}

export interface Timeline {
  /** The start, and then the position after each move. */
  positions: Position[];
  turn: Color;
  legal: Map<Square, Target[]>;
  /** How the moves ended the game, if they did. */
  outcome: Outcome | null;
}

export const PIECE_NAME: Record<PieceSymbol, string> = {
  k: "king",
  q: "queen",
  r: "rook",
  b: "bishop",
  n: "knight",
  p: "pawn",
};
export const COLOR_NAME: Record<Color, string> = { w: "White", b: "Black" };
export const other = (color: Color): Color => (color === "w" ? "b" : "w");
const winFor = (color: Color): Result => (color === "w" ? "1-0" : "0-1");

/** Pieces on the board at the moment, by where each one started. */
const piecesOf = (chess: Chess): BoardPiece[] =>
  chess
    .board()
    .flat()
    .flatMap((piece) => (piece ? [{ ...piece, id: piece.square }] : []));

function outcomeOf(chess: Chess): Outcome | null {
  if (chess.isCheckmate()) return { result: winFor(other(chess.turn())), reason: "checkmate" };
  const reason: Reason | false =
    (chess.isStalemate() && "stalemate") ||
    (chess.isInsufficientMaterial() && "material") ||
    (chess.isThreefoldRepetition() && "repetition") ||
    (chess.isDrawByFiftyMoves() && "fifty");
  return reason ? { result: "1/2-1/2", reason } : null;
}

/** Plays the moves, to get every position and what can be played next. */
export function replay(moves: string[]): Timeline {
  const chess = new Chess();
  const positions: Position[] = [{ pieces: piecesOf(chess), move: null, check: null }];
  for (const san of moves) {
    const move = chess.move(san);
    const rank = move.from[1];
    const taken = move.isEnPassant() ? `${move.to[0]}${rank}` : move.to;
    const castle = move.isKingsideCastle() ? ["h", "f"] : move.isQueensideCastle() ? ["a", "d"] : null;
    const pieces = positions[positions.length - 1].pieces
      .filter(({ square }) => square !== taken)
      .map((piece): BoardPiece => {
        if (piece.square === move.from) {
          return { ...piece, square: move.to, type: move.promotion ?? piece.type };
        }
        if (castle && piece.square === `${castle[0]}${rank}`) {
          return { ...piece, square: `${castle[1]}${rank}` as Square };
        }
        return piece;
      });
    const king = pieces.find(({ type, color }) => type === "k" && color === chess.turn());
    positions.push({
      pieces,
      move: {
        from: move.from,
        to: move.to,
        san: move.san,
        color: move.color,
        capture: move.captured !== undefined,
        castle: castle !== null,
      },
      check: chess.isCheck() && king ? king.square : null,
    });
  }

  const outcome = outcomeOf(chess);
  const legal = new Map<Square, Target[]>();
  for (const move of outcome ? [] : chess.moves({ verbose: true })) {
    const targets = legal.get(move.from) ?? [];
    // A promotion is one move for each piece it can become.
    if (!targets.some(({ to }) => to === move.to)) {
      targets.push({
        to: move.to,
        capture: move.captured !== undefined,
        promotion: move.promotion !== undefined,
      });
    }
    legal.set(move.from, targets);
  }
  return { positions, turn: chess.turn(), legal, outcome };
}

/** The notation of a move, or null if it isn't allowed. */
export function notate(moves: string[], from: Square, to: Square, promotion?: PieceSymbol) {
  const chess = new Chess();
  for (const san of moves) chess.move(san);
  try {
    return chess.move({ from, to, promotion }).san;
  } catch {
    return null;
  }
}

/** The moves as engines write them, such as "e2e4" or "e7e8q". */
export function toUci(moves: string[]) {
  const chess = new Chess();
  return moves.map((san) => chess.move(san).lan);
}

/** What a move of an engine is made of. */
export const fromUci = (move: string) => ({
  from: move.slice(0, 2) as Square,
  to: move.slice(2, 4) as Square,
  promotion: (move[4] || undefined) as PieceSymbol | undefined,
});

/** An engine's move the way people write it. */
export function notateUci(moves: string[], move: string) {
  const { from, to, promotion } = fromUci(move);
  return notate(moves, from, to, promotion);
}

/** Running out of time is a draw if the other side could never win with what is left. */
export function timeoutOf(pieces: BoardPiece[], loser: Color): Outcome {
  const left = pieces
    .filter(({ color, type }) => color !== loser && type !== "k")
    .map(({ type }) => type)
    .join("");
  return ["", "n", "b", "nn"].includes(left)
    ? { result: "1/2-1/2", reason: "timeoutMaterial" }
    : { result: winFor(other(loser)), reason: "timeout" };
}

export const resign = (loser: Color): Outcome => ({
  result: winFor(other(loser)),
  reason: "resignation",
});

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const START: [PieceSymbol, number][] = [
  ["p", 8],
  ["n", 2],
  ["b", 2],
  ["r", 2],
  ["q", 1],
];

/** What a side has taken, cheapest first, and by how many points it is ahead. */
export function materialOf(pieces: BoardPiece[], color: Color) {
  const count = (side: Color, type: PieceSymbol) =>
    pieces.filter((piece) => piece.color === side && piece.type === type).length;
  const points = (side: Color) =>
    pieces.reduce((sum, piece) => sum + (piece.color === side ? VALUE[piece.type] : 0), 0);
  const enemy = other(color);
  // A pawn that promoted was not taken.
  const promoted = START.reduce(
    (sum, [type, start]) => sum + (type === "p" ? 0 : Math.max(0, count(enemy, type) - start)),
    0,
  );
  const taken = START.flatMap(([type, start]) => {
    const missing = start - count(enemy, type) - (type === "p" ? promoted : 0);
    return Array<PieceSymbol>(Math.max(0, missing)).fill(type);
  });
  return { taken, ahead: Math.max(0, points(color) - points(enemy)) };
}

/** Such as "9:05", or "0:09.4" when it is almost over. */
export function formatClock(ms: number) {
  const left = Math.max(0, ms);
  const tenths = Math.floor(left / 100);
  // Rounded up, so a clock only shows zero when it is over.
  const seconds = left < 20_000 ? Math.floor(tenths / 10) : Math.ceil(left / 1000);
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const text = `${hours ? `${hours}:${two(minutes)}` : minutes}:${two(seconds % 60)}`;
  return left < 20_000 ? `${text}.${tenths % 10}` : text;
}

/** Both clocks after some of the moves. */
export function clocksAt({ base, clocks }: Game, ply: number): Record<Color, number> {
  const start = (base ?? 0) * 1000;
  const after = (first: number) =>
    clocks.slice(0, ply).filter((_, index) => index % 2 === first).pop() ?? start;
  return { w: after(0), b: after(1) };
}

/** How long each move took, in milliseconds. The clocks start after the first one. */
export const timesSpent = (game: Game) =>
  game.clocks.map((left, index) => {
    const before = clocksAt(game, index)[index % 2 ? "b" : "w"];
    return index ? Math.max(0, before + game.increment * 1000 - left) : 0;
  });

/** Such as "4.2s" or "1:05". */
export const formatSpent = (ms: number) =>
  ms < 59_950
    ? `${(ms / 1000).toFixed(1)}s`
    : `${Math.floor(Math.round(ms / 1000) / 60)}:${String(Math.round(ms / 1000) % 60).padStart(2, "0")}`;

/** Such as "10 min", "3 + 2" or "No clock". */
export function describeTime(base: number | null, increment: number) {
  if (base === null) return "No clock";
  return increment ? `${base / 60} + ${increment}` : `${base / 60} min`;
}

/** Such as "White won by checkmate". */
export function describeOutcome({ result, reason }: Outcome, { white, black }: Game) {
  const winner = result === "1-0" ? white : result === "0-1" ? black : null;
  return `${winner ? `${winner} won` : "Draw"} ${REASONS[reason]}`;
}

/** The game in the format every chess site can read. */
export function toPgn({ white, black, base, increment, moves, outcome, createdAt }: Game) {
  const day = new Date(createdAt);
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join(".");
  const result = outcome?.result ?? "*";
  const tags = {
    Event: "Casual game",
    Site: "Omnify",
    Date: date,
    Round: "-",
    White: white,
    Black: black,
    Result: result,
    TimeControl: base === null ? "-" : increment ? `${base}+${increment}` : String(base),
  };
  const headers = Object.entries(tags).map(
    // Not every program can read quotes inside a name.
    ([name, value]) => `[${name} "${value.replace(/"/g, "'").replace(/\\/g, "/")}"]`,
  );
  const text = moves.map((san, ply) => (ply % 2 ? san : `${ply / 2 + 1}. ${san}`));
  return `${headers.join("\n")}\n\n${[...text, result].join(" ")}\n`;
}
