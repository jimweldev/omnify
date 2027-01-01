import type { Found, Line, Search } from "./chessEngine";

export interface Bot {
  id: string;
  name: string;
  rating: number;
  /** Who they are, in one sentence. The rest is in chessPersonalities.ts. */
  about: string;
}

/** From someone who just learned the rules to as strong as it gets. */
export const BOT_GROUPS: { label: string; bots: Bot[] }[] = [
  {
    label: "Beginner",
    bots: [
      {
        id: "pip",
        name: "Pip",
        rating: 250,
        about: "Just learned how the pieces move, and is excited about all of them.",
      },
      {
        id: "tilly",
        name: "Tilly",
        rating: 400,
        about: "Brings the queen out early and hopes for the best.",
      },
      { id: "bruno", name: "Bruno", rating: 550, about: "Takes whatever is on the table." },
      {
        id: "nia",
        name: "Nia",
        rating: 700,
        about: "Plays friendly openings and likes a safe king.",
      },
      {
        id: "oscar",
        name: "Oscar",
        rating: 850,
        about: "Read half a book on traps and wants to try them all.",
      },
    ],
  },
  {
    label: "Intermediate",
    bots: [
      {
        id: "lena",
        name: "Lena",
        rating: 1000,
        about: "Plays quiet games on the weekend, without hurry.",
      },
      { id: "marco", name: "Marco", rating: 1150, about: "Attacks first and thinks later." },
      {
        id: "ines",
        name: "Ines",
        rating: 1300,
        about: "Studies every evening and plays by the book.",
      },
      {
        id: "felix",
        name: "Felix",
        rating: 1450,
        about: "Plays it cool, with a slip now and then.",
      },
      {
        id: "yuki",
        name: "Yuki",
        rating: 1600,
        about: "A regular at the club who waits for the right moment.",
      },
    ],
  },
  {
    label: "Advanced",
    bots: [
      {
        id: "amara",
        name: "Amara",
        rating: 1750,
        about: "Loves the Sicilian and never doubts a move.",
      },
      {
        id: "viktor",
        name: "Viktor",
        rating: 1900,
        about: "Says little and punishes every mistake.",
      },
      {
        id: "sofia",
        name: "Sofia",
        rating: 2050,
        about: "Looks for the beautiful move, and often finds it.",
      },
      {
        id: "idris",
        name: "Idris",
        rating: 2200,
        about: "Has seen every kind of game, and learned from them.",
      },
    ],
  },
  {
    label: "Master",
    bots: [
      {
        id: "greta",
        name: "Greta",
        rating: 2350,
        about: "Solid, down to earth, and hard to beat.",
      },
      {
        id: "ravi",
        name: "Ravi",
        rating: 2500,
        about: "Loves wild positions and calculates all of them.",
      },
      { id: "helena", name: "Helena", rating: 2650, about: "Wins with quiet, graceful moves." },
      { id: "magnar", name: "Magnar", rating: 2800, about: "Presses until something breaks." },
    ],
  },
  {
    label: "Engine",
    bots: [
      {
        id: "atlas",
        name: "Atlas",
        rating: 3000,
        about: "Stronger than any person, and aware of it.",
      },
      { id: "stockfish", name: "Stockfish", rating: 3200, about: "Full strength, without mercy." },
    ],
  },
];

const BOTS = BOT_GROUPS.flatMap(({ bots }) => bots);
export const DEFAULT_BOT = "nia";
export const findBot = (id: string) => BOTS.find((bot) => bot.id === id);

/** Stockfish can't limit itself to less than this. */
const LOWEST_ELO = 1320;
/** From here on it plays as well as it can. */
const FULL_STRENGTH = 3200;
/** From here on a bot sees the answer to its move. */
const DEEPER = 1000;
const EVERY_MOVE = 256;
/**
 * How wrong a weaker bot is about each move, in hundredths of a pawn. Measured by letting them
 * play each other, and Stockfish at its lowest rating.
 */
const ERRORS: [rating: number, error: number][] = [
  [250, 600],
  [600, 350],
  [900, 200],
  [999, 165],
  // From here on they look one move further.
  [DEEPER, 200],
  [1320, 120],
];
/** How much a bot's taste counts next to its errors. Little, so it keeps its rating. */
const TASTE = 0.3;
/** Mate counts as this much, so weaker bots can miss it. */
const MATE = 1200;
const MOST = 1000;

function errorOf(rating: number) {
  const next = Math.max(1, ERRORS.findIndex(([other]) => rating <= other));
  const [[fromRating, fromError], [toRating, toError]] = [ERRORS[next - 1], ERRORS[next]];
  const part = (rating - fromRating) / (toRating - fromRating);
  return fromError * (toError / fromError) ** part;
}

/** What to ask the engine for the bot's next move. `left` is what its clock shows. */
export function searchFor(rating: number, moves: string[], left: number | null): Search {
  if (rating < LOWEST_ELO) {
    return { moves, lines: EVERY_MOVE, elo: null, depth: rating < DEEPER ? 1 : 2, millis: 1000 };
  }
  const millis = rating < 2000 ? 300 : 1000;
  return {
    moves,
    lines: 1,
    elo: rating < FULL_STRENGTH ? Math.min(rating, 3190) : null,
    depth: 30,
    millis: Math.round(left === null ? millis : Math.max(20, Math.min(millis, left / 40))),
  };
}

const valueOf = ({ cp, mate }: Line) =>
  mate === null ? Math.max(-MOST, Math.min(MOST, cp ?? 0)) : mate > 0 ? MATE : -MATE;

/** A random number around 0, mostly between -1 and 1. */
const bell = (random: () => number) =>
  Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

/**
 * The move that the bot plays. Weaker bots misjudge moves, so they don't find the best one, and
 * prefer the ones they like.
 */
export function chooseMove(
  rating: number,
  { best, lines }: Found,
  liked = new Map<string, number>(),
  random = Math.random,
) {
  if (rating >= LOWEST_ELO || !lines.length) return best;
  const error = errorOf(rating);
  const judged = lines.map((line) => ({
    move: line.move,
    value: valueOf(line) + error * (bell(random) + TASTE * (liked.get(line.move) ?? 0)),
  }));
  return judged.reduce((a, b) => (b.value > a.value ? b : a)).move;
}

/** How long a bot seems to think, in milliseconds. Less when its clock is running out. */
export function thinkingTime(left: number | null, random = Math.random) {
  const wanted = 500 + random() * 1000;
  return left === null ? wanted : Math.min(wanted, left / 40);
}
