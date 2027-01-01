import { BOT_GROUPS, findBot, type Bot } from "../lib/chessBots";
import { PERSONALITIES } from "../lib/chessPersonalities";

/** By file name, which is the bot's id. */
const PICTURES = import.meta.glob<string>("../assets/bots/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});

/** A bot's portrait. */
export const BotPicture = ({ bot, className = "" }: { bot: string; className?: string }) => (
  <img
    src={PICTURES[`../assets/bots/${bot}.webp`]}
    alt=""
    draggable={false}
    className={`shrink-0 rounded-[4px] bg-[#10151f] object-cover ${className}`}
  />
);

interface Props {
  chosen: string;
  onChoose: (bot: Bot) => void;
}

/** Every bot, from the weakest to the strongest. */
export default function ChessBots({ chosen, onChoose }: Props) {
  const bot = findBot(chosen);
  return (
    <div>
      {bot && (
        <div className="mb-3 flex min-h-26 items-center gap-3 rounded-lg bg-chrome p-3">
          <BotPicture bot={bot.id} className="size-14 rounded-lg" />
          <div className="min-w-0">
            <p className="font-display text-lg leading-tight font-bold">
              {bot.name} <span className="font-semibold text-muted">{bot.rating}</span>
            </p>
            <p className="text-xs font-semibold text-(--play-soft)">{PERSONALITIES[bot.id].style}</p>
            <p className="mt-0.5 text-xs text-muted">{bot.about}</p>
          </div>
        </div>
      )}
      <div role="radiogroup" aria-label="Bot" className="space-y-3">
        {BOT_GROUPS.map(({ label, bots }) => (
          <div key={label}>
            <p className="mb-1.5 text-sm font-semibold">{label}</p>
            <div className="grid grid-cols-5 gap-1.5">
              {bots.map((choice) => (
                <label
                  key={choice.id}
                  data-tooltip={choice.name}
                  className="relative rounded-md p-1 text-center hover:bg-hover has-checked:bg-hover has-checked:outline-2 has-checked:outline-(--play-soft) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
                >
                  <input
                    type="radio"
                    name="chess-bot"
                    className="sr-only"
                    aria-label={`${choice.name}, ${choice.rating}`}
                    checked={choice.id === chosen}
                    onChange={() => onChoose(choice)}
                  />
                  <BotPicture bot={choice.id} className="aspect-square w-full" />
                  <span className="mt-0.5 block text-[11px] font-semibold text-muted tabular-nums">
                    {choice.rating}
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
