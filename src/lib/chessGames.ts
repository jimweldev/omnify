import type { Evaluation } from "./chessReview";
import type { Color, Game, Reason, Result } from "./chess";
import { getDb, inOrder } from "./db";

interface Row {
  id: string;
  white: string;
  black: string;
  base: number | null;
  increment: number;
  moves: string;
  clocks: string;
  result: Result | null;
  reason: Reason | null;
  white_ms: number;
  black_ms: number;
  created_at: string;
  bot: string | null;
  bot_side: Color | null;
  review: string | null;
}

const fromRow = ({
  moves,
  clocks,
  result,
  reason,
  white_ms,
  black_ms,
  created_at,
  bot,
  bot_side,
  review,
  ...row
}: Row): Game => ({
  ...row,
  moves: JSON.parse(moves),
  clocks: JSON.parse(clocks),
  outcome: result && reason && { result, reason },
  ms: { w: white_ms, b: black_ms },
  createdAt: created_at,
  bot: bot && bot_side ? { id: bot, color: bot_side } : null,
  review: readReview(review),
});

/** Reviews from before moves were compared to the second best one have to be made again. */
function readReview(review: string | null): Evaluation[] | null {
  const evaluations: Evaluation[] | null = review && JSON.parse(review);
  return evaluations?.every(({ second }) => second !== undefined) ? evaluations : null;
}

/** The game that isn't over yet, if there is one. */
export const loadUnfinished = () =>
  inOrder(async () => {
    const db = await getDb();
    const rows = await db.select<Row[]>(
      "SELECT * FROM chess_games WHERE result IS NULL ORDER BY created_at DESC LIMIT 1",
    );
    return rows.length ? fromRow(rows[0]) : null;
  });

/** The ids of the bots that lost a game. */
export const listDefeated = () =>
  inOrder(async () => {
    const db = await getDb();
    const rows = await db.select<{ bot: string }[]>(
      `SELECT DISTINCT bot FROM chess_games
       WHERE (bot_side = 'w' AND result = '0-1') OR (bot_side = 'b' AND result = '1-0')`,
    );
    return rows.map(({ bot }) => bot);
  });

export const saveGame = (game: Game) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute(
      `INSERT INTO chess_games
         (id, white, black, base, increment, moves, result, reason, white_ms, black_ms, created_at,
          clocks, bot, bot_side, review)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT(id) DO UPDATE SET
         moves = excluded.moves, clocks = excluded.clocks, result = excluded.result, reason = excluded.reason,
         white_ms = excluded.white_ms, black_ms = excluded.black_ms,
         review = excluded.review,
         updated_at = CURRENT_TIMESTAMP`,
      [
        game.id,
        game.white,
        game.black,
        game.base,
        game.increment,
        JSON.stringify(game.moves),
        game.outcome?.result ?? null,
        game.outcome?.reason ?? null,
        Math.round(game.ms.w),
        Math.round(game.ms.b),
        game.createdAt,
        JSON.stringify(game.clocks.map(Math.round)),
        game.bot?.id ?? null,
        game.bot?.color ?? null,
        game.review && JSON.stringify(game.review),
      ],
    );
  });

export const deleteGame = (id: string) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute("DELETE FROM chess_games WHERE id = $1", [id]);
  });
