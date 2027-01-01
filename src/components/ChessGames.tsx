import { describeTime, REASONS, type Game } from "../lib/chess";

const day = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

interface Props {
  games: Game[];
  onOpen: (game: Game) => void;
}

/** Games that are over, with the score of each player. */
export default function ChessGames({ games, onOpen }: Props) {
  if (!games.length) {
    return <p className="pt-8 text-center text-sm text-muted">Games you finish are kept here.</p>;
  }
  return (
    <ul className="-mx-2 -mt-1">
      {games.map((game) => {
        const { id, white, black, base, increment, createdAt, outcome } = game;
        const [first, second] = (outcome?.result ?? "").replace(/1\/2/g, "½").split("-");
        const rows = [
          { name: white, score: first, box: "bg-[#f6f5f3]" },
          { name: black, score: second, box: "bg-[#1b1a18]" },
        ];
        return (
          <li key={id} className="border-b border-line last:border-0">
            <button
              type="button"
              className="my-1 w-full rounded-lg px-2 py-2 text-left hover:bg-hover"
              onClick={() => onOpen(game)}
            >
              {rows.map(({ name, score, box }, index) => (
                <span key={index} className="flex items-center gap-2 text-sm">
                  <span
                    aria-hidden="true"
                    className={`size-3 shrink-0 rounded-[2px] border border-line-strong ${box}`}
                  />
                  <span className={`truncate ${score === "1" ? "font-bold" : ""}`}>{name}</span>
                  <span className="ml-auto font-bold tabular-nums">{score}</span>
                </span>
              ))}
              <span className="mt-1 block text-xs text-muted">
                {describeTime(base, increment)}, {outcome && REASONS[outcome.reason]},{" "}
                {day(createdAt)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
