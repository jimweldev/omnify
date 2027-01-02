import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Crown, Equal, Flag, Hash, Timer, X, type LucideIcon } from "lucide-react";
import {
  PIECE_NAME,
  type BoardPiece,
  type Color,
  type PieceSymbol,
  type Position,
  type Square,
  type Target,
} from "../lib/chess";
import { ANIMATIONS, type Preferences } from "../lib/chessPreferences";
import type { Premove } from "../lib/chessPremoves";
import type { Grade } from "../lib/chessGrades";
import ChessPiece from "./ChessPiece";
import { GRADES, GradeBadge } from "./ChessReview";

const FILES = "abcdefgh";
const INDEXES = [0, 1, 2, 3, 4, 5, 6, 7];
const PROMOTIONS: PieceSymbol[] = ["q", "n", "r", "b"];

interface Drag {
  id: string;
  from: Square;
  /** The middle of the piece, in squares from the top left. */
  x: number;
  y: number;
  /** Whether it was already selected, so a second click lets go of it. */
  wasSelected: boolean;
}

interface Arrow {
  from: Square;
  to: Square;
}

/** How the game ended for one of the kings. */
export type Ending = "won" | "checkmated" | "resigned" | "timeout" | "draw";

const ENDINGS: Record<Ending, { Icon: LucideIcon; color: string }> = {
  won: { Icon: Crown, color: "bg-[#5f9339]" },
  checkmated: { Icon: Hash, color: "bg-[#c9302b]" },
  resigned: { Icon: Flag, color: "bg-[#c9302b]" },
  timeout: { Icon: Timer, color: "bg-[#c9302b]" },
  draw: { Icon: Equal, color: "bg-[#6f6c67]" },
};

interface Props {
  position: Position;
  /** Where each piece can go. Empty if nothing can be moved. */
  legal: Map<Square, Target[]>;
  /** The side at the bottom. */
  bottom: Color;
  preferences: Preferences;
  /** Shown on the kings when the game is over. */
  endings?: Record<Color, Ending>;
  /** An arrow for the move that the engine would play. */
  advice?: { from: Square; to: Square };
  /** What the move that led here is worth. */
  grade?: Grade;
  /** Moves that wait for the other side. */
  premoves: Premove[];
  onCancelPremoves: () => void;
  onMove: (from: Square, to: Square, promotion?: PieceSymbol) => void;
  /** Shown on top of the board. */
  children?: ReactNode;
}

/**
 * Pieces move by dragging or by clicking twice. The right mouse button marks squares and draws
 * arrows, or lets go of the piece that is held or selected.
 */
export default function ChessBoard({
  position,
  legal,
  bottom,
  preferences,
  endings,
  advice,
  grade,
  premoves,
  onCancelPremoves,
  onMove,
  children,
}: Props) {
  const board = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** A dropped piece is already in its place, so it must not slide there. */
  const [dropped, setDropped] = useState<string | null>(null);
  const [promoting, setPromoting] = useState<Arrow | null>(null);
  const [marked, setMarked] = useState<Square[]>([]);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const markFrom = useRef<Square | null>(null);

  const { pieces, move, check } = position;
  // Another position makes all of this out of date.
  const [shown, setShown] = useState(position);
  if (shown !== position) {
    setShown(position);
    // A piece that is being moved while the other side moves stays in the hand.
    const holds = (id: string | undefined, square: Square) =>
      id !== undefined && legal.has(square) && pieces.some((piece) => piece.id === id && piece.square === square);
    const chosen = shown.pieces.find((piece) => piece.square === selected);
    if (!selected || !holds(chosen?.id, selected)) setSelected(null);
    if (drag && !holds(drag.id, drag.from)) setDrag(null);
    setPromoting(null);
    setMarked([]);
    setArrows([]);
  }

  useEffect(() => {
    if (!dropped) return;
    const timer = setTimeout(() => setDropped(null), 60);
    return () => clearTimeout(timer);
  }, [dropped]);

  useEffect(() => {
    if (!promoting) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPromoting(null);
    };
    document.addEventListener("keydown", cancel);
    return () => document.removeEventListener("keydown", cancel);
  }, [promoting]);

  const flip = (index: number) => (bottom === "w" ? index : 7 - index);
  /** The column and row on screen. */
  const placeOf = (square: Square) => ({
    x: flip(FILES.indexOf(square[0])),
    y: flip(8 - Number(square[1])),
  });
  const squareAt = (x: number, y: number) => `${FILES[flip(x)]}${8 - flip(y)}` as Square;

  function pointOf(event: PointerEvent) {
    const { left, top, width, height } = (board.current as HTMLDivElement).getBoundingClientRect();
    const x = ((event.clientX - left) / width) * 8;
    const y = ((event.clientY - top) / height) * 8;
    const inside = x >= 0 && y >= 0 && x < 8 && y < 8;
    return { x, y, square: inside ? squareAt(Math.floor(x), Math.floor(y)) : null };
  }

  const targets = (selected && legal.get(selected)) || [];

  /** Resolves to whether the move is allowed. */
  function tryMove(from: Square, to: Square) {
    const target = legal.get(from)?.find((other) => other.to === to);
    if (!target) return false;
    setSelected(null);
    if (!target.promotion) onMove(from, to);
    else if (preferences.autoQueen) onMove(from, to, "q");
    else setPromoting({ from, to });
    return true;
  }

  function letGo() {
    setDrag(null);
    setSelected(null);
  }

  function press(event: PointerEvent<HTMLDivElement>) {
    if (promoting || (event.target as Element).closest("[data-overlay]")) return;
    const { x, y, square } = pointOf(event);
    if (!square) return;
    if (event.button === 2) {
      if (selected) {
        letGo();
        return;
      }
      if (premoves.length) {
        onCancelPremoves();
        return;
      }
      markFrom.current = square;
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button || drag) return;
    setMarked([]);
    setArrows([]);
    const piece = pieces.find((other) => other.square === square);
    // Clicking another piece of the same side chooses it. A premove can still be dragged there.
    const chooses = piece && legal.has(square);
    if (selected && selected !== square && !chooses && tryMove(selected, square)) return;
    if (!piece || !legal.size || !legal.has(square)) {
      setSelected(null);
      return;
    }
    if (preferences.method === "click") {
      setSelected(selected === square ? null : square);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelected(square);
    setDrag({ id: piece.id, from: square, x, y, wasSelected: selected === square });
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    const { square } = pointOf(event);
    if (event.button === 2) {
      const from = markFrom.current;
      markFrom.current = null;
      if (!from || !square) return;
      if (from === square) {
        setMarked((current) =>
          current.includes(square)
            ? current.filter((other) => other !== square)
            : [...current, square],
        );
      } else {
        const same = (arrow: Arrow) => arrow.from === from && arrow.to === square;
        setArrows((current) =>
          current.some(same)
            ? current.filter((arrow) => !same(arrow))
            : [...current, { from, to: square }],
        );
      }
      return;
    }
    if (event.button || !drag) return;
    setDrag(null);
    if (square === drag.from) {
      if (drag.wasSelected || preferences.method === "drag") setSelected(null);
    } else if (square && tryMove(drag.from, square)) {
      setDropped(drag.id);
    } else if (preferences.method === "drag") {
      setSelected(null);
    }
  }

  const over = drag && {
    x: Math.min(7, Math.max(0, Math.floor(drag.x))),
    y: Math.min(7, Math.max(0, Math.floor(drag.y))),
  };
  // The pawn waits on the last rank while its new piece is chosen.
  const placeNow = (piece: BoardPiece) =>
    placeOf(promoting && piece.square === promoting.from ? promoting.to : piece.square);
  const box = (square: Square) => {
    const { x, y } = placeOf(square);
    return { left: `${x * 12.5}%`, top: `${y * 12.5}%` };
  };
  const drawn = [
    ...(advice ? [{ ...advice, color: "var(--advice)" }] : []),
    ...arrows.map((arrow) => ({ ...arrow, color: "var(--arrow)" })),
  ];
  const highlighted = preferences.highlights ? [move?.from, move?.to, selected] : [];
  const duration = ANIMATIONS.find(({ value }) => value === preferences.animation)?.ms ?? 0;
  const squareClass = "pointer-events-none absolute size-1/8";

  return (
    <div
      ref={board}
      role="group"
      aria-label={`Chess board, ${bottom === "w" ? "White" : "Black"} at the bottom`}
      data-board={preferences.board}
      className={`chess-board relative isolate aspect-square w-full touch-none overflow-hidden rounded-md ${
        drag ? "cursor-grabbing" : ""
      }`}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={press}
      onPointerMove={(event) => {
        if (!drag) return;
        // While the left button is down, pressing the right one counts as moving.
        if (event.buttons & 2) {
          letGo();
          return;
        }
        const { x, y } = pointOf(event);
        setDrag({ ...drag, x, y });
      }}
      onPointerUp={release}
      onPointerCancel={() => setDrag(null)}
    >
      <div className="grid size-full grid-cols-8" aria-hidden="true">
        {INDEXES.flatMap((y) =>
          INDEXES.map((x) => {
            const square = squareAt(x, y);
            const dark = (x + y) % 2 === 1;
            return (
              <div
                key={square}
                data-square={square}
                className={`relative aspect-square text-[clamp(9px,1.7cqmin,14px)] leading-none font-semibold ${
                  dark
                    ? "bg-(--square-dark) text-(--square-light)"
                    : "bg-(--square-light) text-(--square-dark)"
                }`}
              >
                {preferences.coordinates && x === 0 && <span className="absolute top-[6%] left-[6%]">{square[1]}</span>}
                {preferences.coordinates && y === 7 && <span className="absolute right-[7%] bottom-[6%]">{square[0]}</span>}
              </div>
            );
          }),
        )}
      </div>

      {[...new Set(highlighted)].map(
        (square) =>
          square && (
            <div
              key={square}
              className={`${squareClass} bg-(--moved)`}
              style={{
                ...box(square),
                // A reviewed move has the color of its grade.
                ...(grade && square !== selected && { background: `${GRADES[grade].color}99` }),
              }}
            />
          ),
      )}
      {[...new Set(premoves.flatMap(({ from, to }) => [from, to]))].map((square) => (
        <div key={square} className={`${squareClass} bg-(--premove)`} style={box(square)} />
      ))}
      {marked.map((square) => (
        <div key={square} className={`${squareClass} bg-(--marked)`} style={box(square)} />
      ))}
      {check && (
        <div
          className={`${squareClass} bg-[radial-gradient(circle,#ef2b2b_15%,rgb(226_40_40/0.65)_45%,transparent_75%)]`}
          style={box(check)}
        />
      )}
      {over && (
        <div
          className={`${squareClass} border-[0.35cqmin] border-white/80`}
          style={{ left: `${over.x * 12.5}%`, top: `${over.y * 12.5}%` }}
        />
      )}

      {pieces.map((piece) => {
        const dragged = drag?.id === piece.id;
        const { x, y } = dragged ? { x: drag.x - 0.5, y: drag.y - 0.5 } : placeNow(piece);
        const still = dragged || dropped === piece.id || promoting?.from === piece.square;
        return (
          <div
            // Turning the board around must not make the pieces slide across it.
            key={`${bottom}${piece.id}`}
            role="img"
            aria-label={`${piece.color === "w" ? "White" : "Black"} ${PIECE_NAME[piece.type]} on ${piece.square}`}
            className={`absolute top-0 left-0 size-1/8 ${
              still
                ? ""
                : "transition-transform ease-out motion-reduce:transition-none"
            } ${dragged ? "z-10" : legal.has(piece.square) ? "cursor-grab" : ""}`}
            style={{
              transform: `translate(${x * 100}%, ${y * 100}%)`,
              transitionDuration: still ? undefined : `${duration}ms`,
            }}
          >
            <ChessPiece type={piece.type} color={piece.color} className="size-full" />
          </div>
        );
      })}

      {endings &&
        pieces.map(({ id, type, color, square }) => {
          if (type !== "k") return null;
          const { Icon, color: background } = ENDINGS[endings[color]];
          return (
            <div key={id} className={squareClass} style={box(square)} aria-hidden="true">
              <span
                className={`absolute top-[3%] right-[3%] grid size-[42%] place-items-center rounded-full text-white shadow-md ${background}`}
              >
                <Icon className="size-3/5" strokeWidth={2.75} />
              </span>
            </div>
          );
        })}

      {(preferences.targets ? targets : []).map(({ to, capture }) => (
        <div key={to} className={`${squareClass} grid place-items-center`} style={box(to)}>
          {capture ? (
            <span className="size-full rounded-full border-[1.1cqmin] border-(--target)" />
          ) : (
            <span className="size-1/3 rounded-full bg-(--target)" />
          )}
        </div>
      ))}

      {move && grade && (
        <div className={squareClass} style={box(move.to)}>
          <GradeBadge
            grade={grade}
            className="absolute top-[3%] right-[3%] size-[38%] text-[1.9cqmin] shadow-md"
          />
        </div>
      )}

      {!!drawn.length && (
        <svg
          viewBox="0 0 8 8"
          className="pointer-events-none absolute inset-0 size-full opacity-80"
          aria-hidden="true"
        >
          {drawn.map(({ from, to, color }, index) => {
            const a = placeOf(from);
            const b = placeOf(to);
            const length = Math.hypot(b.x - a.x, b.y - a.y);
            const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
            const neck = length - 0.36;
            return (
              <path
                key={index}
                fill={color}
                d={`M.32-.1H${neck}V-.26L${length} 0 ${neck} .26V.1H.32z`}
                transform={`translate(${a.x + 0.5} ${a.y + 0.5}) rotate(${angle})`}
              />
            );
          })}
        </svg>
      )}

      {promoting && (
        <div
          data-overlay
          className="absolute inset-0 z-20 bg-black/35"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPromoting(null);
          }}
        >
          <div
            role="group"
            aria-label="Promote to"
            className={`absolute flex w-1/8 overflow-hidden rounded-md bg-white shadow-xl ${
              placeOf(promoting.to).y ? "bottom-0 flex-col-reverse" : "top-0 flex-col"
            }`}
            style={{ left: `${placeOf(promoting.to).x * 12.5}%` }}
          >
            {PROMOTIONS.map((type) => (
              <button
                key={type}
                type="button"
                aria-label={PIECE_NAME[type]}
                className="aspect-square w-full -outline-offset-2 hover:bg-[#dfe4e8] focus-visible:outline-[#1a2027]"
                onClick={() => {
                  setPromoting(null);
                  onMove(promoting.from, promoting.to, type);
                }}
              >
                <ChessPiece
                  type={type}
                  color={promoting.to[1] === "8" ? "w" : "b"}
                  className="size-full"
                />
              </button>
            ))}
            <button
              type="button"
              aria-label="Cancel"
              className="grid h-[4cqmin] min-h-5 w-full place-items-center bg-[#eceff1] text-[#56616c] -outline-offset-2 hover:bg-[#dfe4e8] focus-visible:outline-[#1a2027]"
              onClick={() => setPromoting(null)}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
      {children && (
        <div data-overlay className="absolute inset-0 z-20">
          {children}
        </div>
      )}
    </div>
  );
}
