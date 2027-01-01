import type { BoardPiece, Color, PieceSymbol, Square, Target } from "./chess";

/** A move to play as soon as the other side has moved, if it is allowed then. */
export interface Premove {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
}

const FILES = "abcdefgh";
const AHEAD = [1, 2, 3, 4, 5, 6, 7];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const far = (directions: number[][]) =>
  directions.flatMap(([x, y]) => AHEAD.map((steps) => [x * steps, y * steps]));
const STEPS: Record<Exclude<PieceSymbol, "p">, number[][]> = {
  n: JUMPS,
  b: far(DIAGONAL),
  r: far(STRAIGHT),
  q: far([...STRAIGHT, ...DIAGONAL]),
  k: [...STRAIGHT, ...DIAGONAL],
};

function stepsOf({ type, color, square, id }: BoardPiece, pieces: BoardPiece[]) {
  if (type === "p") {
    const up = color === "w" ? 1 : -1;
    const first = square[1] === (color === "w" ? "2" : "7");
    return [[0, up], [1, up], [-1, up], ...(first ? [[0, 2 * up]] : [])];
  }
  if (type !== "k" || square !== id || square[0] !== "e") return STEPS[type];
  const rook = (file: string) =>
    pieces.some((other) => other.square === `${file}${square[1]}` && other.id === other.square);
  return [...STEPS.k, ...(rook("h") ? [[2, 0]] : []), ...(rook("a") ? [[-2, 0]] : [])];
}

/** Every square a piece could reach, because what is in its way may be gone by then. */
export function premoveTargets(pieces: BoardPiece[], color: Color) {
  const targets = new Map<Square, Target[]>();
  for (const piece of pieces) {
    if (piece.color !== color) continue;
    const file = FILES.indexOf(piece.square[0]);
    const rank = Number(piece.square[1]);
    const reached = stepsOf(piece, pieces).flatMap(([x, y]): Target[] => {
      const to = rank + y;
      if (!FILES[file + x] || to < 1 || to > 8) return [];
      const promotion = piece.type === "p" && (to === 1 || to === 8);
      return [{ to: `${FILES[file + x]}${to}` as Square, capture: false, promotion }];
    });
    targets.set(piece.square, reached);
  }
  return targets;
}

/** The pieces as if the premoves were played. */
export const afterPremoves = (pieces: BoardPiece[], premoves: Premove[]) =>
  premoves.reduce((current, { from, to, promotion }) => {
    const moving = current.find(({ square }) => square === from);
    if (!moving) return current;
    const steps = FILES.indexOf(to[0]) - FILES.indexOf(from[0]);
    const castles = moving.type === "k" && Math.abs(steps) === 2;
    const rook = castles && `${steps > 0 ? "h" : "a"}${from[1]}`;
    return current
      .filter(({ square }) => square !== to)
      .map((piece): BoardPiece => {
        if (piece === moving) return { ...piece, square: to, type: promotion ?? piece.type };
        if (piece.square === rook) {
          return { ...piece, square: `${steps > 0 ? "f" : "d"}${from[1]}` as Square };
        }
        return piece;
      });
  }, pieces);
