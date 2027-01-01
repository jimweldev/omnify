import { useEffect, useRef } from "react";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from "lucide-react";
import { formatSpent, type Color, type PieceSymbol } from "../lib/chess";
import type { Grade } from "../lib/chessGrades";
import ChessPiece from "./ChessPiece";
import { GRADES, GradeBadge } from "./ChessReview";

/** These are nothing special, so the list stays calm without them. */
const QUIET: Grade[] = ["book", "excellent", "good"];

interface Props {
  moves: string[];
  /** How long each move took, in milliseconds. Empty without clocks. */
  spent: number[];
  /** What each move is worth. Empty until the game is reviewed. */
  grades: Grade[];
  /** How many moves the board shows. */
  ply: number;
  onShow: (ply: number) => void;
}

/** A move with a picture of the piece instead of its letter. */
function Notation({ san, color }: { san: string; color: Color }) {
  if (!/^[KQRBN]/.test(san)) return san;
  return (
    <>
      <ChessPiece
        type={san[0].toLowerCase() as PieceSymbol}
        color={color}
        className={`size-4.5 ${color === "b" ? "brightness-[2.1]" : ""}`}
      />
      {san.slice(1)}
    </>
  );
}

/** The moves in two columns. Clicking one shows the board after it. */
export default function ChessMoves({ moves, spent, grades, ply, onShow }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const longest = Math.max(1, ...spent);

  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const current = element.querySelector("[aria-current]");
    if (current) current.scrollIntoView({ block: "nearest" });
    else element.scrollTop = 0;
  }, [ply, moves]);

  const steps = [
    { label: "First position", Icon: ChevronFirst, to: 0 },
    { label: "Previous move", Icon: ChevronLeft, to: ply - 1 },
    { label: "Next move", Icon: ChevronRight, to: ply + 1 },
    { label: "Last position", Icon: ChevronLast, to: moves.length },
  ];

  return (
    <>
      <ol
        ref={list}
        aria-label="Moves"
        className="min-h-28 flex-1 overflow-y-auto py-1 text-sm"
      >
        {Array.from({ length: Math.ceil(moves.length / 2) }, (_, row) => (
          <li
            key={row}
            className="grid grid-cols-[1.75rem_1fr_1fr_3.75rem] items-center gap-1 px-3 py-0.5 even:bg-chrome"
          >
            <span className="text-muted tabular-nums">{row + 1}.</span>
            {[row * 2 + 1, row * 2 + 2].map((number) =>
              number <= moves.length ? (
                <button
                  key={number}
                  type="button"
                  aria-label={[moves[number - 1], GRADES[grades[number - 1]]?.label].filter(Boolean).join(", ")}
                  aria-current={number === ply ? "true" : undefined}
                  className={`-ml-1 flex h-7 w-fit items-center rounded-[4px] border-b-2 px-1.5 font-semibold ${
                    number === ply
                      ? "border-line-strong bg-hover"
                      : "border-transparent hover:bg-hover"
                  }`}
                  onClick={() => onShow(number)}
                >
                  <Notation san={moves[number - 1]} color={number % 2 ? "w" : "b"} />
                  {grades[number - 1] && !QUIET.includes(grades[number - 1]) && (
                    <GradeBadge grade={grades[number - 1]} className="ml-1 size-4 text-[9px]" />
                  )}
                </button>
              ) : (
                <span key={number} />
              ),
            )}
            <span className="text-right text-[10px] leading-3.5 text-muted tabular-nums">
              {[row * 2, row * 2 + 1].map(
                (index) =>
                  spent[index] !== undefined && (
                    <span key={index} className="flex items-center justify-end gap-1">
                      {formatSpent(spent[index])}
                      <span
                        aria-hidden="true"
                        className={`h-2 rounded-[1px] ${index % 2 ? "bg-[#6b6763]" : "bg-[#d9d6d0]"}`}
                        style={{ width: `${2 + (spent[index] / longest) * 20}px` }}
                      />
                    </span>
                  ),
              )}
            </span>
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-4 gap-1 px-3 pt-2">
        {steps.map(({ label, Icon, to }) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            data-tooltip={label}
            disabled={to === ply || to < 0 || to > moves.length}
            className="grid h-10 place-items-center rounded-md bg-(--button) enabled:hover:brightness-115 disabled:text-muted disabled:opacity-50"
            onClick={() => onShow(to)}
          >
            <Icon size={22} strokeWidth={2.5} />
          </button>
        ))}
      </div>
    </>
  );
}
