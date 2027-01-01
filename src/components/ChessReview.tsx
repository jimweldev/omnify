import { BookOpen, Star, ThumbsUp, X, type LucideIcon } from "lucide-react";
import type { Color, Game } from "../lib/chess";
import type { Grade } from "../lib/chessGrades";
import { accuracyOf, formatEvaluation, type Evaluation } from "../lib/chessReview";

/** From the best to the worst, as in the summary. */
export const GRADES: Record<Grade, { label: string; symbol: string | LucideIcon; color: string }> = {
  brilliant: { label: "Brilliant", symbol: "!!", color: "#1fa89b" },
  great: { label: "Great", symbol: "!", color: "#6a8fb5" },
  book: { label: "Book", symbol: BookOpen, color: "#b98a63" },
  best: { label: "Best", symbol: Star, color: "#6fa43c" },
  excellent: { label: "Excellent", symbol: ThumbsUp, color: "#6fa43c" },
  good: { label: "Good", symbol: "✓", color: "#86a267" },
  inaccuracy: { label: "Inaccuracy", symbol: "?!", color: "#e0aa1c" },
  mistake: { label: "Mistake", symbol: "?", color: "#ea8a3a" },
  miss: { label: "Miss", symbol: X, color: "#f0695c" },
  blunder: { label: "Blunder", symbol: "??", color: "#e0392c" },
};

export function GradeBadge({ grade, className = "" }: { grade: Grade; className?: string }) {
  const { symbol: Symbol, color } = GRADES[grade];
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full leading-none font-bold text-white ${className}`}
      style={{ background: color }}
    >
      {typeof Symbol === "string" ? (
        Symbol
      ) : (
        <Symbol
          className={`size-[62%] ${Symbol === Star || Symbol === ThumbsUp ? "fill-current" : ""}`}
          strokeWidth={Symbol === X ? 4 : 2.5}
        />
      )}
    </span>
  );
}

/** Next to the board: who is better, and by how much. */
export function EvaluationBar({ evaluation, bottom }: { evaluation: Evaluation; bottom: Color }) {
  const { chance } = evaluation;
  // Something of both sides stays visible until it is mate.
  const white = evaluation.mate === null ? Math.min(96, Math.max(4, chance)) : chance;
  const text = formatEvaluation(evaluation);
  const atBottom = (chance >= 50 ? "w" : "b") === bottom;
  return (
    <div
      role="img"
      aria-label={`Evaluation ${text}`}
      className={`relative flex h-full w-5 overflow-hidden rounded-[3px] bg-[#1b1a18] ${
        bottom === "w" ? "flex-col-reverse" : "flex-col"
      }`}
    >
      <div
        className="w-full bg-[#f6f5f3] transition-[height] duration-300 motion-reduce:transition-none"
        style={{ height: `${white}%` }}
      />
      <span
        className={`absolute inset-x-0 text-center text-[9px] font-bold tabular-nums ${
          atBottom ? "bottom-1" : "top-1"
        } ${chance >= 50 ? "text-[#262421]" : "text-white"}`}
      >
        {text.replace(/^[+-]/, "")}
      </span>
    </div>
  );
}

interface SummaryProps {
  game: Game;
  evaluations: Evaluation[];
  grades: Grade[];
}

/** How well both sides played. */
export default function ChessReview({ game, evaluations, grades }: SummaryProps) {
  const accuracy = (color: Color) => accuracyOf(evaluations, color)?.toFixed(1) ?? "–";
  const count = (grade: Grade, side: number) =>
    grades.filter((other, index) => other === grade && index % 2 === side).length;
  const cell = "text-center font-semibold tabular-nums";
  return (
    <table className="w-full table-fixed text-xs">
      <thead>
        <tr>
          <td />
          <th scope="col" className="w-20 truncate pb-1 font-semibold">{game.white}</th>
          <th scope="col" className="w-20 truncate pb-1 font-semibold">{game.black}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row" className="text-left font-semibold">Accuracy</th>
          <td className={`${cell} text-sm`}>{accuracy("w")}</td>
          <td className={`${cell} text-sm`}>{accuracy("b")}</td>
        </tr>
        {(Object.keys(GRADES) as Grade[]).map((grade) => (
          <tr key={grade}>
            <th scope="row" className="py-0.5 text-left font-medium text-muted">
              <span className="flex items-center gap-1.5">
                <GradeBadge grade={grade} className="size-4 text-[9px]" />
                {GRADES[grade].label}
              </span>
            </th>
            <td className={cell}>{count(grade, 0)}</td>
            <td className={cell}>{count(grade, 1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
