import { useState } from "react";
import {
  Bot,
  ChevronDown,
  Download,
  Infinity as NoClock,
  Rocket,
  Timer,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { z } from "zod";
import { describeTime, other, type Color, type Game } from "../lib/chess";
import { DEFAULT_BOT, findBot } from "../lib/chessBots";
import ChessBots from "./ChessBots";
import { playButtonClass, roomButtonClass } from "./chessButtons";
import { DOWNLOAD_SIZE } from "./EngineDialog";
import { submitWith, useAppForm, validationLogic } from "./form";

const NAMES_KEY = "chess.names";
const TIME_KEY = "chess.time";
/** Who to play against: "bot" or "people", the bot, and the side to play. */
const OPPONENT_KEY = "chess.opponent";
/** Minutes and the seconds added after each move. */
const TIMES: { label: string; Icon: LucideIcon; color: string; times: [number, number][] }[] = [
  { label: "Bullet", Icon: Rocket, color: "text-[#e8a33d]", times: [[1, 0], [1, 1], [2, 1]] },
  { label: "Blitz", Icon: Zap, color: "text-[#f5cf3c]", times: [[3, 0], [3, 2], [5, 0]] },
  { label: "Rapid", Icon: Timer, color: "text-(--play-soft)", times: [[10, 0], [10, 5], [15, 10]] },
];
const MAX_MINUTES = 180;
const MAX_INCREMENT = 60;

/** What the button that opens the choices says. */
function summaryOf(time: string, minutes: string, increment: string) {
  if (time === "none") return { text: "No clock", Icon: NoClock, color: "text-muted" };
  const [base, added] = (time === "custom" ? `${minutes}+${increment}` : time)
    .split("+")
    .map((part) => Number(part) || 0);
  // Estimated for a game of 40 moves, like most chess sites do.
  const total = base + (added * 40) / 60;
  const { label, Icon, color } = TIMES[total < 3 ? 0 : total < 10 ? 1 : 2];
  return { text: `${describeTime(base * 60, added)} (${label})`, Icon, color };
}

const wholeNumber = (min: number, max: number) => (text: string) =>
  /^\d+$/.test(text.trim()) && Number(text) >= min && Number(text) <= max;

const SCHEMA = z
  .object({
    opponent: z.string(),
    bot: z.string(),
    side: z.string(),
    white: z.string(),
    black: z.string(),
    time: z.string(),
    minutes: z.string(),
    increment: z.string(),
  })
  .superRefine(({ opponent, white, black, time, minutes, increment }, context) => {
    for (const [path, name] of Object.entries(opponent === "people" ? { white, black } : {})) {
      const length = name.trim().length;
      if (length && length <= 40) continue;
      const message = length ? "Use at most 40 characters" : "Enter a name";
      context.addIssue({ code: "custom", path: [path], message });
    }
    if (time !== "custom") return;
    if (!wholeNumber(1, MAX_MINUTES)(minutes)) {
      const message = `Enter 1 to ${MAX_MINUTES}`;
      context.addIssue({ code: "custom", path: ["minutes"], message });
    }
    if (!wholeNumber(0, MAX_INCREMENT)(increment)) {
      const message = `Enter 0 to ${MAX_INCREMENT}`;
      context.addIssue({ code: "custom", path: ["increment"], message });
    }
  });

export interface NewGame {
  white: string;
  black: string;
  base: number | null;
  increment: number;
  bot: Game["bot"];
}

const OPPONENTS = [
  { value: "bot", label: "Bot", Icon: Bot },
  { value: "people", label: "Two players", Icon: Users },
];
const SIDES = [
  { value: "w", label: "White" },
  { value: "random", label: "Random" },
  { value: "b", label: "Black" },
];

/** The names of a game against a bot. */
export function namesAgainst({ id, color }: NonNullable<Game["bot"]>) {
  const bot = findBot(id);
  const names = { [color]: bot ? `${bot.name} (${bot.rating})` : "Bot", [other(color)]: "You" };
  return { white: names.w, black: names.b };
}

const choiceClass =
  "relative rounded-md bg-(--button) px-1 py-2.5 text-center text-sm font-semibold hover:brightness-115 has-checked:outline-2 has-checked:outline-(--play-soft) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink";

interface Props {
  /** The bots can't play until the chess engine is downloaded. */
  needsDownload: boolean;
  /** The ids of the bots that lost a game. */
  defeated: string[];
  onStart: (game: NewGame) => void;
}

/** Chooses the players and the clock. Remembers what was chosen last. */
export default function ChessSetup({ needsDownload, defeated, onStart }: Props) {
  const [choosing, setChoosing] = useState(false);
  const [white = "White", black = "Black"] = (localStorage.getItem(NAMES_KEY) ?? "White\nBlack")
    .split("\n")
    .map((name) => name || undefined);
  const [time = "10+0", minutes = "20", increment = "5"] = (localStorage.getItem(TIME_KEY) ?? "10+0")
    .split(" ");
  const [opponent = "bot", savedBot = "", side = "w"] = (
    localStorage.getItem(OPPONENT_KEY) ?? ""
  )
    .split(" ")
    .map((part) => part || undefined);
  const bot = findBot(savedBot) ? savedBot : DEFAULT_BOT;
  const form = useAppForm({
    defaultValues: { opponent, bot, side, white, black, time, minutes, increment },
    validationLogic,
    validators: { onDynamic: SCHEMA },
    onSubmit: ({ value }) => {
      localStorage.setItem(OPPONENT_KEY, `${value.opponent} ${value.bot} ${value.side}`);
      const side = value.side === "random" ? (Math.random() < 0.5 ? "w" : "b") : value.side;
      const against =
        value.opponent === "bot" ? { id: value.bot, color: other(side as Color) } : null;
      const names = against
        ? namesAgainst(against)
        : { white: value.white.trim(), black: value.black.trim() };
      if (!against) localStorage.setItem(NAMES_KEY, `${names.white}\n${names.black}`);
      localStorage.setItem(
        TIME_KEY,
        value.time === "custom"
          ? `custom ${Number(value.minutes)} ${Number(value.increment)}`
          : value.time,
      );
      const [base, added] =
        value.time === "custom" ? [value.minutes, value.increment] : value.time.split("+");
      onStart({
        ...names,
        bot: against,
        base: value.time === "none" ? null : Number(base) * 60,
        increment: value.time === "none" ? 0 : Number(added),
      });
    },
  });

  return (
    <form
      noValidate
      autoComplete="off"
      spellCheck={false}
      className="space-y-3"
      onSubmit={submitWith(form)}
    >
      <form.AppField name="opponent">
        {(field) => (
          <div role="radiogroup" aria-label="Opponent" className="grid grid-cols-2 gap-2">
            {OPPONENTS.map(({ value, label, Icon }) => (
              <label key={value} className={`flex items-center justify-center gap-1.5 ${choiceClass}`}>
                <input
                  type="radio"
                  name="chess-opponent"
                  className="sr-only"
                  checked={field.state.value === value}
                  onChange={() => field.handleChange(value)}
                />
                <Icon size={16} strokeWidth={2.25} aria-hidden="true" />
                {label}
              </label>
            ))}
          </div>
        )}
      </form.AppField>
      <form.Subscribe selector={({ values }) => values}>
        {(values) => {
          const { text, Icon, color } = summaryOf(values.time, values.minutes, values.increment);
          return (
            <button
              type="button"
              aria-expanded={choosing}
              className={`relative w-full py-3.5 text-base ${roomButtonClass}`}
              onClick={() => setChoosing(!choosing)}
            >
              <Icon size={20} strokeWidth={2.5} className={color} aria-hidden="true" />
              {text}
              <ChevronDown
                size={18}
                strokeWidth={3}
                aria-hidden="true"
                className={`absolute right-3 text-muted ${choosing ? "rotate-180" : ""}`}
              />
            </button>
          );
        }}
      </form.Subscribe>

      {choosing && (
        <form.AppField name="time">
          {(field) => {
            const option = (value: string, label: string) => (
              <label
                key={value}
                className={choiceClass}
              >
                <input
                  type="radio"
                  name="chess-time"
                  className="sr-only"
                  checked={field.state.value === value}
                  onChange={() => field.handleChange(value)}
                />
                {label}
              </label>
            );
            return (
              <div role="radiogroup" aria-label="Time" className="space-y-3">
                {TIMES.map(({ label, Icon, color, times }) => (
                  <div key={label}>
                    <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
                      <Icon size={15} strokeWidth={2.5} className={color} aria-hidden="true" />
                      {label}
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {times.map(([base, added]) =>
                        option(`${base}+${added}`, describeTime(base * 60, added)),
                      )}
                    </div>
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2">
                  {option("custom", "Custom")}
                  {option("none", "No clock")}
                </div>
              </div>
            );
          }}
        </form.AppField>
      )}
      <form.Subscribe selector={({ values }) => values.time === "custom"}>
        {(custom) =>
          custom && (
            <div className="grid grid-cols-2 gap-3">
              <form.AppField name="minutes">
                {(field) => <field.Input label="Minutes each" inputMode="numeric" />}
              </form.AppField>
              <form.AppField name="increment">
                {(field) => <field.Input label="Seconds per move" inputMode="numeric" />}
              </form.AppField>
            </div>
          )
        }
      </form.Subscribe>
      <form.Subscribe selector={({ values }) => values.opponent === "bot"}>
        {(against) =>
          against ? (
            <>
              <form.AppField name="side">
                {(field) => (
                  <div role="radiogroup" aria-label="Your side" className="grid grid-cols-3 gap-2">
                    {SIDES.map(({ value, label }) => (
                      <label
                        key={value}
                        className={`flex items-center justify-center gap-1.5 ${choiceClass}`}
                      >
                        <input
                          type="radio"
                          name="chess-side"
                          className="sr-only"
                          checked={field.state.value === value}
                          onChange={() => field.handleChange(value)}
                        />
                        {value !== "random" && (
                          <span
                            aria-hidden="true"
                            className={`size-3 rounded-[2px] border border-line-strong ${
                              value === "w" ? "bg-[#f6f5f3]" : "bg-[#1b1a18]"
                            }`}
                          />
                        )}
                        {label}
                      </label>
                    ))}
                  </div>
                )}
              </form.AppField>
              <form.AppField name="bot">
                {(field) => (
                  <ChessBots
                    asleep={needsDownload}
                    defeated={defeated}
                    chosen={field.state.value}
                    onChoose={({ id }) => field.handleChange(id)}
                  />
                )}
              </form.AppField>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <form.AppField name="white">{(field) => <field.Input label="White" />}</form.AppField>
              <form.AppField name="black">{(field) => <field.Input label="Black" />}</form.AppField>
            </div>
          )
        }
      </form.Subscribe>
      {/* Stays in view while the bots scroll. */}
      <div className="sticky -bottom-4 -mx-4 -mb-4 bg-surface p-4">
        <form.Subscribe selector={({ values }) => needsDownload && values.opponent === "bot"}>
          {(downloads) => (
            <>
              <button type="submit" className={`w-full ${playButtonClass}`}>
                {downloads && <Download size={19} strokeWidth={2.5} aria-hidden="true" />}
                {downloads ? "Download bots" : "Start game"}
              </button>
              {downloads && (
                <p className="mt-2 text-center text-xs text-muted">
                  {DOWNLOAD_SIZE}, downloaded only once
                </p>
              )}
            </>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
