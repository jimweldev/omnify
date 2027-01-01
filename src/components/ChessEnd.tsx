import { X } from "lucide-react";
import { REASONS, RESULT_TEXT, type Color, type Game, type Outcome } from "../lib/chess";
import { PlayerPicture } from "./ChessPlayer";
import { playButtonClass, roomButtonClass } from "./chessButtons";

interface Props {
  game: Game;
  outcome: Outcome;
  onRematch: () => void;
  onNewGame: () => void;
  onReview: () => void;
  onClose: () => void;
}

/** Shown on the board when a game has just ended. */
export default function ChessEnd({ game, outcome, onRematch, onNewGame, onReview, onClose }: Props) {
  const winner = outcome.result === "1-0" ? "w" : outcome.result === "0-1" ? "b" : null;
  const player = (color: Color, name: string) => (
    <div className="flex w-24 min-w-0 flex-col items-center gap-1.5">
      <PlayerPicture
        color={color}
        bot={game.bot?.color === color ? game.bot.id : undefined}
        className={`size-14 rounded-lg ${winner === color ? "ring-4 ring-(--play-soft)" : ""}`}
      />
      <span className="max-w-full truncate text-sm font-semibold">{name}</span>
    </div>
  );

  return (
    <div className="grid size-full place-items-center p-2">
      <div
        role="dialog"
        aria-label="Game over"
        className="w-72 max-w-full overflow-hidden rounded-xl bg-surface text-center shadow-2xl"
      >
        <div className="relative bg-(--button) px-9 py-3">
          <h2 className="truncate font-display text-xl font-bold">
            {winner ? `${winner === "w" ? game.white : game.black} won!` : "Draw"}
          </h2>
          <p className="text-sm text-muted">{REASONS[outcome.reason]}</p>
          <button
            type="button"
            aria-label="Close"
            className="absolute top-2 right-2 grid size-7 place-items-center rounded-md text-muted hover:text-ink"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex items-center justify-center gap-2 px-3 pt-4">
          {player("w", game.white)}
          <span className="pb-6 font-display text-lg font-bold tabular-nums">
            {RESULT_TEXT[outcome.result]}
          </span>
          {player("b", game.black)}
        </div>
        <div className="space-y-2 p-4">
          <button
            type="button"
            autoFocus
            className={`w-full ${playButtonClass}`}
            onClick={onRematch}
          >
            Rematch
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={roomButtonClass} onClick={onReview}>
              Review
            </button>
            <button type="button" className={roomButtonClass} onClick={onNewGame}>
              New game
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
