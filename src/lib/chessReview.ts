import { toUci, type Color, type Game } from "./chess";
import { searchMove, type Found, type Line } from "./chessEngine";
import { gradeMoves, type Grade } from "./chessGrades";

/** What the engine thinks of a position. */
export interface Evaluation {
  /** In hundredths of a pawn. Positive is good for White. Null if it leads to mate. */
  cp: number | null;
  /** Moves until mate. Positive if White mates, and 0 if it is mate already. */
  mate: number | null;
  /** The best move, such as "e2e4". Null if the game is over. */
  best: string | null;
  /** White's chance to win, from 0 to 100. */
  chance: number;
  /** The same after the second best move. Null if there is no other move. */
  second: number | null;
}

const REVIEW = { lines: 2, elo: null, depth: 16, millis: 600 };
const HINT = { lines: 1, elo: null, depth: 18, millis: 800 };

/** The curve that Lichess fitted to its games. */
const chanceOf = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * cp));

/** White's chance to win after this line. */
function chanceAfter({ cp, mate }: Line, side: number) {
  if (mate !== null) return mate * side > 0 ? 100 : 0;
  return chanceOf((cp ?? 0) * side);
}

export function evaluate({ best, lines }: Found, turn: Color): Evaluation {
  const side = turn === "w" ? 1 : -1;
  const [line, other] = lines;
  const second = other ? chanceAfter(other, side) : null;
  if (!line) return { cp: 0, mate: null, best, chance: 50, second };
  const chance = chanceAfter(line, side);
  if (line.mate !== null) return { cp: null, mate: line.mate * side, best, chance, second };
  // Without a minus zero.
  return { cp: (line.cp ?? 0) * side || 0, mate: null, best, chance, second };
}

const ended = (game: Game): Evaluation => {
  // Resigning or running out of time doesn't change what is on the board.
  const winner = game.outcome?.result;
  return game.outcome?.reason === "checkmate"
    ? { cp: null, mate: 0, best: null, chance: winner === "1-0" ? 100 : 0, second: null }
    : { cp: 0, mate: null, best: null, chance: 50, second: null };
};
const ON_THE_BOARD = ["checkmate", "stalemate", "repetition", "material", "fifty"];

/** Looks at every position of the game. `isWanted` is asked before each one. */
export async function review(
  game: Game,
  onProgress: (part: number) => void,
  isWanted: () => boolean,
): Promise<Evaluation[] | null> {
  const moves = toUci(game.moves);
  const evaluations: Evaluation[] = [];
  for (let ply = 0; ply <= moves.length; ply += 1) {
    if (!isWanted()) return null;
    const over = ply === moves.length && ON_THE_BOARD.includes(game.outcome?.reason ?? "");
    evaluations.push(
      over
        ? ended(game)
        : evaluate(await searchMove({ ...REVIEW, moves: moves.slice(0, ply) }), ply % 2 ? "b" : "w"),
    );
    onProgress((ply + 1) / (moves.length + 1));
  }
  return evaluations;
}

/** How much winning chance the move gave away, from 0 to 100. */
function lossOf(evaluations: Evaluation[], ply: number) {
  const change = evaluations[ply].chance - evaluations[ply - 1].chance;
  return Math.max(0, ply % 2 ? -change : change);
}

/** What each move is worth. The first one is for the first move. */
export const gradesOf = (game: Game, evaluations: Evaluation[]): Grade[] =>
  gradeMoves(game.moves, evaluations);

/** How well a side played, from 0 to 100. Null if it never moved. */
export function accuracyOf(evaluations: Evaluation[], color: Color) {
  const scores: number[] = [];
  for (let ply = color === "w" ? 1 : 2; ply < evaluations.length; ply += 2) {
    // Lichess's formula too.
    const score = 103.1668 * Math.exp(-0.04354 * lossOf(evaluations, ply)) - 3.1669;
    scores.push(Math.min(100, Math.max(0, score)));
  }
  return scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
}

/** Such as "+1.3", "-0.4" or "M3". */
export function formatEvaluation({ cp, mate }: Evaluation) {
  if (mate !== null) return mate ? `${mate < 0 ? "-" : ""}M${Math.abs(mate)}` : "#";
  const pawns = ((cp ?? 0) / 100).toFixed(1);
  return Number(pawns) > 0 ? `+${pawns}` : pawns.replace(/^-0\.0$/, "0.0");
}

export const findHint = async (moves: string[]) =>
  (await searchMove({ ...HINT, moves: toUci(moves) })).best;

