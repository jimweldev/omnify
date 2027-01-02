import { useState } from "react";
import { Bot, Download, Lightbulb, ScanSearch } from "lucide-react";
import { installEngine } from "../lib/chessEngine";
import { BotPicture } from "./ChessBots";
import { playButtonClass, roomButtonClass } from "./chessButtons";
import Dialog from "./Dialog";

export const DOWNLOAD_SIZE = "81 MB";

/** Some of the bots, from the weakest to the strongest. */
const WAITING = ["pip", "nia", "marco", "helena", "magnar", "stockfish"];
const USES = [
  { Icon: Bot, label: "20 bots" },
  { Icon: Lightbulb, label: "Hints" },
  { Icon: ScanSearch, label: "Game review" },
];

interface Props {
  onReady: () => void;
  onClose: () => void;
}

/** Downloads Stockfish, which is needed for bots, hints and reviews. */
export default function EngineDialog({ onReady, onClose }: Props) {
  /** How much is downloaded, from 0 to 1, or null if it isn't downloading. */
  const [part, setPart] = useState<number | null>(null);
  const [error, setError] = useState("");
  const percent = Math.floor((part ?? 0) * 100);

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
    <Dialog
      title="Wake up the bots"
      className="chess-room"
      onClose={() => part === null && onClose()}
    >
      <div className="space-y-4 px-6 pb-6 text-sm">
        {/* They get their color back while the download goes on. */}
        <div aria-hidden="true" className="grid grid-cols-6 gap-2">
          {WAITING.map((bot, index) => (
            <BotPicture
              key={bot}
              bot={bot}
              className={`aspect-square w-full transition duration-500 motion-reduce:transition-none ${
                (part ?? 0) * WAITING.length >= index + 1 ? "" : "opacity-55 grayscale"
              }`}
            />
          ))}
        </div>
        <p>
          Bots, hints and reviews use Stockfish, a free chess engine. It is downloaded once from its
          official page on GitHub, and then works offline.
        </p>
        <ul className="grid grid-cols-3 gap-2">
          {USES.map(({ Icon, label }) => (
            <li
              key={label}
              className="flex flex-col items-center gap-1 rounded-lg bg-chrome py-2.5 text-xs font-semibold"
            >
              <Icon size={19} className="text-(--play-soft)" aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-work-text">
            {error}
          </p>
        )}
        {part !== null ? (
          <div>
            <div
              role="progressbar"
              aria-label="Download"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-3 overflow-hidden rounded-full bg-(--button)"
            >
              <div
                className="h-full rounded-full bg-(--play) transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="mt-1.5 flex justify-between text-xs text-muted tabular-nums">
              <span>{part < 1 ? `Downloading ${DOWNLOAD_SIZE}` : "Checking and unpacking"}</span>
              <span>{percent}%</span>
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button type="button" data-autofocus className={playButtonClass} onClick={download}>
              <Download size={19} strokeWidth={2.5} aria-hidden="true" />
              {error ? "Try again" : `Download (${DOWNLOAD_SIZE})`}
            </button>
            <button type="button" className={`px-4 ${roomButtonClass}`} onClick={onClose}>
              Not now
            </button>
          </div>
        )}
        <p className="text-xs text-muted">
          Stockfish is a separate program by the Stockfish developers, shared under the GNU GPL 3.
          Its source code is at github.com/official-stockfish/Stockfish.
        </p>
      </div>
    </Dialog>
  );
}
