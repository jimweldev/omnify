interface Props {
  moves: string[];
  /** How many of them are done. */
  done: number;
  onJump: (to: number) => void;
}

/** The moves of an algorithm. Press one to go to right after it. */
export default function MoveStrip({ moves, done, onJump }: Props) {
  return (
    <ol aria-label="Moves" className="flex flex-wrap justify-center gap-1">
      {moves.map((move, index) => (
        <li key={index}>
          <button
            type="button"
            aria-current={index === done - 1 ? "step" : undefined}
            className={`min-w-8 rounded-md px-1.5 py-0.5 font-display text-base font-semibold tabular-nums ${
              index === done - 1
                ? "bg-ink text-surface"
                : index < done
                  ? "text-muted hover:bg-hover"
                  : "hover:bg-hover"
            }`}
            onClick={() => onJump(index + 1)}
          >
            {move}
          </button>
        </li>
      ))}
    </ol>
  );
}
