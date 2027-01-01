import { useEffect, useState } from "react";
import { Clock3, UserRound } from "lucide-react";
import { formatClock, materialOf, type BoardPiece, type Color } from "../lib/chess";
import { BotPicture } from "./ChessBots";
import ChessPiece from "./ChessPiece";

/** Less than this is shown as running out. */
const LOW_MS = 20_000;
const TICK_MS = 100;

interface ClockProps {
  /** What was left when the turn started. */
  ms: number;
  /** When the turn started, from `performance.now()`, or null if it isn't running. */
  since: number | null;
}

/** White has a white clock and Black a black one. The one that isn't running is faded. */
function Clock({ ms, since, color }: ClockProps & { color: Color }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (since === null) return;
    const update = () => setNow(performance.now());
    update();
    const timer = setInterval(update, TICK_MS);
    return () => clearInterval(timer);
  }, [since]);

  const running = since !== null;
  const left = running ? ms - Math.max(0, now - since) : ms;
  const colors =
    running && left < LOW_MS
      ? "bg-work text-white"
      : color === "w"
        ? "bg-[#f6f5f3] text-[#262421]"
        : "bg-[#1b1a18] text-white";
  return (
    <span
      role="timer"
      className={`ml-auto flex h-10 min-w-28 shrink-0 items-center justify-end gap-2 rounded-md px-2.5 font-display text-2xl font-bold tabular-nums ${colors} ${
        running ? "" : "opacity-50"
      }`}
    >
      {running && (
        <Clock3
          size={17}
          strokeWidth={2.5}
          aria-hidden="true"
          className="mr-auto"
          // A quarter turn each second.
          style={{ transform: `rotate(${Math.floor((ms - left) / 1000) * 90}deg)` }}
        />
      )}
      {formatClock(left)}
    </span>
  );
}

interface Props {
  name: string;
  color: Color;
  pieces: BoardPiece[];
  /** Left out without clocks. */
  clock?: ClockProps;
  /** Left out for a person. */
  bot?: string;
  /** What the bot says, or null while it is quiet. */
  says?: string | null;
}

interface PictureProps {
  color: Color;
  /** Left out for a person. */
  bot?: string;
  className?: string;
}

export function PlayerPicture({ color, bot, className = "" }: PictureProps) {
  if (bot) return <BotPicture bot={bot} className={className} />;
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-end justify-center overflow-hidden rounded-[4px] ${
        color === "w" ? "bg-[#c9c6c1] text-white" : "bg-[#4b4844] text-[#1f1e1b]"
      } ${className}`}
    >
      <UserRound className="size-[88%] translate-y-[8%] fill-current" strokeWidth={1.5} />
    </span>
  );
}

/** A player with what they have taken and their clock. */
export default function ChessPlayer({ name, color, pieces, clock, bot, says }: Props) {
  const { taken, ahead } = materialOf(pieces, color);
  return (
    <div className="@container flex h-14 items-center gap-2.5">
      <PlayerPicture color={color} bot={bot} className="size-10" />
      {/* On a narrow board, what the bot says covers its name for a while, not the clock. */}
      <div className="relative flex min-w-0 flex-1 items-center gap-4">
        <div className={`h-10 ${bot ? "min-w-0 @md:max-w-[60%] @md:shrink-0" : "min-w-0"}`}>
          <p className="truncate text-sm leading-tight font-bold">{name}</p>
          <p className="mt-0.5 flex h-5 items-center text-xs font-medium text-muted">
            {taken.map((type, index) => (
              <ChessPiece
                key={index}
                type={type}
                color={color === "w" ? "b" : "w"}
                className={`size-4.5 shrink-0 ${color === "w" ? "brightness-[2.1]" : ""} ${
                  type === taken[index - 1] ? "-ml-2.5" : ""
                }`}
              />
            ))}
            {!!ahead && <span className="ml-1">+{ahead}</span>}
          </p>
        </div>
        {bot && (
          <div
            role="log"
            aria-label={`${name} says`}
            className="pointer-events-none min-w-0 flex-1 @max-md:absolute @max-md:inset-0 @max-md:flex @max-md:items-center"
          >
            {says && (
              <p
                key={says}
                className="chess-speech line-clamp-3 w-fit rounded-lg bg-[#f6f5f3] px-2 py-1 text-[11px] leading-tight font-medium text-[#262421] @md:line-clamp-2 @md:px-2.5 @md:py-1.5 @md:text-xs"
              >
                {says}
              </p>
            )}
          </div>
        )}
      </div>
      {clock && <Clock {...clock} color={color} />}
    </div>
  );
}
