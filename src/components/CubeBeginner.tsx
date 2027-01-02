import { ArrowLeft, ArrowRight, Play } from "lucide-react";
import { BEGINNER_STEPS, movesOf, startOf, type Demo } from "../lib/cubeBeginner";
import { buttonClass } from "./buttons";
import CubeTop from "./CubeTop";

interface Props {
  /** Which step is open, from 0. */
  step: number;
  /** The demo that the cube shows. */
  selected: Demo;
  playing: boolean;
  /** How many of its moves are not done yet, while it is playing. */
  left: number;
  onStep: (step: number) => void;
  /** Shows the case, without playing it. */
  onSelect: (demo: Demo) => void;
  onPlay: () => void;
}

export default function CubeBeginner({
  step,
  selected,
  playing,
  left,
  onStep,
  onSelect,
  onPlay,
}: Props) {
  const { title, goal, how, demos, hasPictures } = BEGINNER_STEPS[step];

  function renderDemo(demo: Demo) {
    const moves = demo.moves.split(" ");
    const { label, times = 1 } = demo;
    const done = movesOf(demo).length - left;
    const isSelected = demo === selected;
    const current = isSelected && playing && left ? done % moves.length : -1;
    return (
      <li
        key={label}
        className={`flex items-center rounded-lg border ${isSelected ? "border-ink" : "border-line"}`}
      >
        <button
          type="button"
          aria-pressed={isSelected}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-hover"
          onClick={() => onSelect(demo)}
        >
          {hasPictures && <CubeTop cube={startOf(demo)} />}
          <span className="min-w-0">
            <span className="block text-xs text-muted">
              {label}
              {times > 1 && `, ${times} times`}
            </span>
            <span className="-mx-1 flex flex-wrap font-display text-base font-semibold">
              {moves.map((move, index) => (
                <span
                  key={index}
                  className={`rounded px-1 ${index === current ? "bg-ink text-surface" : ""}`}
                >
                  {move}
                </span>
              ))}
            </span>
          </span>
        </button>
        {isSelected && (
          <button
            type="button"
            aria-label={`Play ${label}`}
            data-tooltip="Play"
            className="mx-2.5 grid size-9 shrink-0 place-items-center rounded-full bg-ink text-surface hover:opacity-85"
            onClick={onPlay}
          >
            <Play size={15} className="translate-x-px fill-current" />
          </button>
        )}
      </li>
    );
  }

  return (
    <div className="p-4 text-sm leading-relaxed">
      <ol aria-label="Steps" className="grid grid-cols-7 gap-1.5">
        {BEGINNER_STEPS.map((other, index) => (
          <li key={other.title}>
            <button
              type="button"
              aria-label={`Step ${index + 1}: ${other.title}`}
              data-tooltip={other.title}
              aria-current={index === step ? "step" : undefined}
              className={`w-full rounded-md border py-1 font-medium ${
                index === step
                  ? "border-ink bg-ink text-surface"
                  : "border-line text-muted hover:bg-hover hover:text-ink"
              }`}
              onClick={() => onStep(index)}
            >
              {index + 1}
            </button>
          </li>
        ))}
      </ol>
      <h2 className="mt-4 font-display text-xl font-semibold">{title}</h2>
      <p className="mt-1">{goal}</p>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 marker:text-muted">
        {how.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <ul aria-label="Algorithms" className="mt-4 space-y-2">
        {demos.map(renderDemo)}
      </ul>
      <div className="mt-5 flex justify-between gap-2">
        <button
          type="button"
          disabled={step === 0}
          className={`flex items-center gap-2 ${buttonClass}`}
          onClick={() => onStep(step - 1)}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back
        </button>
        <button
          type="button"
          disabled={step === BEGINNER_STEPS.length - 1}
          className={`flex items-center gap-2 ${buttonClass}`}
          onClick={() => onStep(step + 1)}
        >
          Next
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
