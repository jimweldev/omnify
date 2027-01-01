import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";
import { isBook } from "./chessOpenings";
import type { Evaluation } from "./chessReview";

/** The classes of chess.com, except "Tricky", which needs to know what other players would do. */
export type Grade =
  | "brilliant"
  | "great"
  | "book"
  | "best"
  | "excellent"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder";

/** Points of winning chance that a move gives away to get the grade. These are chess.com's. */
const WORST: [Grade, number][] = [
  ["blunder", 20],
  ["mistake", 10],
  ["inaccuracy", 5],
  ["good", 2],
  ["excellent", 0],
];
const EXCELLENT = 2;
const MISTAKE = 10;
/** Chess.com doesn't tell the numbers for the rest, so these are estimates, in chance to win. */
const WINNING = 70;
/** So much that even a sacrifice isn't special anymore. */
const DECIDED = 88;
/** Below this, the position is bad. */
const LEVEL = 45;
/** How much worse the second best move must be if only one move is good. */
const ONLY_MOVE = 10;
/** In pawns. Less than this isn't a sacrifice. */
const SACRIFICE = 2;

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/** What the side to move wins by taking on this square, if both sides then take as they should. */
function winsOn(chess: Chess, square: Square): number {
  const victim = chess.get(square);
  if (!victim) return 0;
  const [taker] = chess
    .moves({ verbose: true })
    .filter(({ to, captured }) => to === square && captured)
    .sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  if (!taker) return 0;
  chess.move(taker);
  const back = winsOn(chess, square);
  chess.undo();
  return Math.max(0, VALUE[victim.type] - back);
}

/** Whether the other side can now win a piece that is worth more than what the move took. */
function isSacrifice(after: Chess, move: Move) {
  if (move.promotion) return false;
  const taken = move.captured ? VALUE[move.captured] : 0;
  return after
    .board()
    .flat()
    .some(
      (piece) =>
        piece &&
        piece.color === move.color &&
        piece.type !== "p" &&
        piece.type !== "k" &&
        winsOn(after, piece.square) - taken >= SACRIFICE,
    );
}

/** What each move is worth. There is one more evaluation than there are moves. */
export function gradeMoves(moves: string[], evaluations: Evaluation[]): Grade[] {
  const chess = new Chess();
  let previous: Move | null = null;
  /** What the other side gave away with the move before. */
  let gift = 0;
  return moves.map((san, index) => {
    const white = index % 2 === 0;
    /** The chance of the side that moves. */
    const mine = (chance: number) => (white ? chance : 100 - chance);
    const { best, chance, second } = evaluations[index];
    const before = mine(chance);
    const after = mine(evaluations[index + 1].chance);
    const loss = Math.max(0, before - after);
    const given = gift;
    gift = loss;

    const inCheck = chess.inCheck();
    const move = chess.move(san);
    const last = previous;
    previous = move;

    if (isBook(moves.slice(0, index + 1))) return "book";
    const isBest = move.lan === best || chess.isCheckmate();
    // Null if it was the only move. That is never special.
    const other = second === null ? null : isBest ? mine(second) : before;
    if (other !== null && (isBest || loss < EXCELLENT) && after >= LEVEL) {
      if (!inCheck && other < DECIDED && isSacrifice(chess, move)) return "brilliant";
      const only = isBest && before - other >= ONLY_MOVE && other < WINNING;
      // Mate, taking back, and taking something for free are easy to find.
      const easy =
        chess.isCheckmate() ||
        (move.captured && (last?.to === move.to || !winsOn(chess, move.to)));
      if (only && !easy) return "great";
    }
    if (isBest) return "best";
    // The other side let the win slip, and so did this move, but it lost nothing more than that.
    const missed = given >= MISTAKE && loss >= MISTAKE && before >= WINNING && after < WINNING;
    if (missed && loss < given + MISTAKE) return "miss";
    return WORST.find(([, least]) => loss >= least)?.[0] ?? "excellent";
  });
}
