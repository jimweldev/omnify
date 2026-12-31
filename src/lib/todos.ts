import { getDb, inOrder } from "./db";

/** The columns, in order. The ids are stored in the database. */
export const STATUSES = ["todo", "doing", "done"] as const;
export type Status = (typeof STATUSES)[number];

export interface Todo {
  id: string;
  title: string;
}

export type Board = Record<Status, Todo[]>;

export const loadBoard = () =>
  inOrder(async (): Promise<Board> => {
    const db = await getDb();
    const rows = await db.select<(Todo & { status: Status })[]>(
      "SELECT id, title, status FROM todos ORDER BY position, created_at",
    );
    const board: Board = { todo: [], doing: [], done: [] };
    for (const { id, title, status } of rows) board[status].push({ id, title });
    return board;
  });

/** Adds a task at the top of To do. */
export const addTodo = ({ id, title }: Todo) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute(
      `INSERT INTO todos (id, title, position)
       SELECT $1, $2, COALESCE(MIN(position), 0) - 1 FROM todos WHERE status = 'todo'`,
      [id, title],
    );
  });

export const renameTodo = ({ id, title }: Todo) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute(
      "UPDATE todos SET title = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
      [title, id],
    );
  });

export const deleteTodo = (id: string) =>
  inOrder(async () => {
    const db = await getDb();
    await db.execute("DELETE FROM todos WHERE id = $1", [id]);
  });

/** Saves every task's column and place. One statement, so it is all or nothing. */
export const saveOrder = (board: Board) =>
  inOrder(async () => {
    const places = STATUSES.flatMap((status) =>
      board[status].map(({ id }, position) => ({ id, status, position })),
    );
    const db = await getDb();
    await db.execute(
      `UPDATE todos
       SET status = place.status, position = place.position, updated_at = CURRENT_TIMESTAMP
       FROM (
         SELECT value ->> 'id' AS id, value ->> 'status' AS status, value ->> 'position' AS position
         FROM json_each($1)
       ) AS place
       WHERE todos.id = place.id
         AND (todos.status <> place.status OR todos.position <> place.position)`,
      [JSON.stringify(places)],
    );
  });
