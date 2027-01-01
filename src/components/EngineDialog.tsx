import { useState } from "react";
import { installEngine } from "../lib/chessEngine";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";

interface Props {
  onReady: () => void;
  onClose: () => void;
}

/** Downloads Stockfish, which is needed for bots, hints and reviews. */
export default function EngineDialog({ onReady, onClose }: Props) {
  /** How much is downloaded, from 0 to 1, or null if it isn't downloading. */
  const [part, setPart] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function download() {
    setError("");
    setPart(0);
    try {
      await installEngine(setPart);
    } catch (reason) {
      setError(`Couldn't download Stockfish: ${reason}`);
      setPart(null);
      return;
    }
    onReady();
  }

  return (
    // Closing it would leave the download running unseen.
    <Dialog title="Download the chess engine" onClose={() => part === null && onClose()}>
      <div className="space-y-4 px-6 pb-6 text-sm">
        <p>
          Bots, hints and game reviews use Stockfish, a free chess engine. It is downloaded once
          (81 MB) from its official page on GitHub, and then works offline.
        </p>
        <p className="text-muted">
          Stockfish is a separate program, made by the Stockfish developers and shared under the GNU
          GPL 3. Its source code is at github.com/official-stockfish/Stockfish.
        </p>
        {error && (
          <p role="alert" className="text-work-text">
            {error}
          </p>
        )}
        {part !== null ? (
          <div>
            <progress
              value={part}
              aria-label="Download"
              className="h-2 w-full overflow-hidden accent-ink"
            />
            <p className="mt-1 text-muted tabular-nums">
              {part < 1 ? `Downloading, ${Math.floor(part * 100)}%` : "Checking and unpacking"}
            </p>
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              data-autofocus
              className={primaryButtonClass}
              onClick={download}
            >
              Download
            </button>
            <button type="button" className={buttonClass} onClick={onClose}>
              Not now
            </button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
