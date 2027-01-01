import { Check, Lightbulb, Play, RotateCcw, Shuffle } from "lucide-react";
import { caseOf, type Case } from "../lib/cubeCases";
import type { Progress, Step } from "../lib/cubeSolver";
import { buttonClass, primaryButtonClass } from "./buttons";
import CaseDiagram from "./CaseDiagram";
import Choice from "./Choice";

export type Method = "two-look" | "full";

interface Props {
  progress: Progress;
  /** How to do it on a real cube. Empty once the cube was solved or reset. */
  scramble: string[];
  method: Method;
  solution: Step[] | null;
  /** Which step of the solution the cube is at. */
  current: number;
  onScramble: () => void;
  onReset: () => void;
  onMethod: (method: Method) => void;
  onSolve: () => void;
  onPlay: (step: number) => void;
  onCase: (item: Case) => void;
}

export default function CubeSolve({
  progress,
  scramble,
  method,
  solution,
  current,
  onScramble,
  onReset,
  onMethod,
  onSolve,
  onPlay,
  onCase,
}: Props) {
  const { cross, pairs, oriented, solved } = progress;
  const stages = [
    { name: "Cross", done: cross },
    { name: `F2L ${pairs}/4`, done: pairs === 4 },
    { name: "OLL", done: oriented },
    { name: "PLL", done: oriented && solved },
  ];

  return (
    <div className="p-4">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`flex items-center justify-center gap-2 ${buttonClass}`}
          onClick={onScramble}
        >
          <Shuffle size={16} aria-hidden="true" />
          Scramble
        </button>
        <button
          type="button"
          className={`flex items-center justify-center gap-2 ${buttonClass}`}
          onClick={onReset}
        >
          <RotateCcw size={16} aria-hidden="true" />
          Reset
        </button>
      </div>
      {!!scramble.length && (
        <div className="mt-3 rounded-lg bg-chrome p-3 text-sm">
          <p className="text-xs text-muted">
            For your real cube, with yellow on top and green in front:
          </p>
          <p className="mt-1 font-display font-semibold select-text">{scramble.join(" ")}</p>
        </div>
      )}

      <ol aria-label="Progress" className="mt-4 grid grid-cols-4 gap-1.5">
        {stages.map(({ name, done }) => (
          <li
            key={name}
            className={`flex items-center justify-center gap-1 rounded-md border py-1.5 text-xs font-medium ${
              done ? "border-ink bg-ink text-surface" : "border-line text-muted"
            }`}
          >
            {done && <Check size={12} strokeWidth={3} aria-hidden="true" />}
            {name}
            <span className="sr-only">{done ? "done" : "not done"}</span>
          </li>
        ))}
      </ol>

      <div className="mt-4">
        <Choice
          label="Last layer"
          value={method}
          options={[
            { value: "two-look", label: "Two-look" },
            { value: "full", label: "Full OLL and PLL" },
          ]}
          onChange={onMethod}
        />
      </div>

      {!solution && (
        <>
          <p role="status" className="mt-4 text-sm text-muted">
            {solved
              ? "The cube is solved. Scramble it, or drag the layers to mix it up yourself."
              : "Drag the layers to solve it yourself. If you are stuck, see how to go on from here."}
          </p>
          {!solved && (
            <button
              type="button"
              className={`mt-3 flex w-full items-center justify-center gap-2 ${primaryButtonClass}`}
              onClick={onSolve}
            >
              <Lightbulb size={16} aria-hidden="true" />
              Show me how
            </button>
          )}
        </>
      )}

      {solution && (
        <ol aria-label="Solution" className="mt-4 space-y-1">
          {solution.map((step, index) => {
            const open = index === current;
            return (
              <li
                key={index}
                aria-current={open ? "step" : undefined}
                className={`rounded-lg border ${open ? "border-line-strong" : "border-transparent"}`}
              >
                <button
                  type="button"
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-hover"
                  onClick={() => onPlay(index)}
                >
                  <span
                    aria-hidden="true"
                    className={`grid size-5 shrink-0 place-items-center rounded-full text-xs ${
                      index < current ? "bg-ink text-surface" : "bg-chrome text-muted"
                    }`}
                  >
                    {index < current ? <Check size={12} strokeWidth={3} /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">{step.title}</span>
                  <span className="text-xs font-normal text-muted">{step.stage}</span>
                </button>
                {open && (
                  <div className="px-3 pb-3 text-sm">
                    <p className="text-muted">{step.text}</p>
                    <div className="mt-2 flex items-center gap-3">
                      {step.caseId && (
                        <button
                          type="button"
                          aria-label={`Open ${step.caseId}`}
                          data-tooltip={`Open ${step.caseId}`}
                          className="size-14 shrink-0 rounded-lg p-1 hover:bg-hover"
                          onClick={() => onCase(caseOf(step.caseId as string))}
                        >
                          <CaseDiagram item={caseOf(step.caseId)} />
                        </button>
                      )}
                      <p className="font-display font-semibold select-text">
                        {step.moves.join(" ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={`mt-3 flex w-full items-center justify-center gap-2 ${primaryButtonClass}`}
                      onClick={() => onPlay(index)}
                    >
                      <Play size={14} className="fill-current" aria-hidden="true" />
                      Play this step
                    </button>
                  </div>
                )}
              </li>
            );
          })}
          {current >= solution.length && (
            <li role="status" className="px-3 pt-2 text-sm font-medium">
              Solved! Scramble it and try the first steps yourself.
            </li>
          )}
        </ol>
      )}
    </div>
  );
}
