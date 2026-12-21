import { useCallback, useEffect, useRef, useState } from "react"

import {
  createTodo,
  deleteDoneTodos,
  deleteTodo,
  listTodos,
  saveBoard,
  STATUSES,
  updateTodo,
  type Board,
  type Todo,
  type TodoStatus,
} from "@/lib/todos"

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function byPosition(a: Todo, b: Todo) {
  return a.position - b.position || a.id - b.id
}

/** Todo ids per column, in display order. */
export function boardOf(todos: Todo[]): Board {
  const board = { todo: [], in_progress: [], done: [] } as Board
  for (const todo of [...todos].sort(byPosition)) board[todo.status].push(todo.id)
  return board
}

function applyBoard(todos: Todo[], board: Board): Todo[] {
  const placed = new Map<number, { status: TodoStatus; position: number }>()
  for (const status of STATUSES) {
    board[status].forEach((id, position) => placed.set(id, { status, position }))
  }
  return todos.map((t) => {
    const place = placed.get(t.id)
    return place ? { ...t, ...place, done: place.status === "done" } : t
  })
}

export function useTodos() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const todosRef = useRef(todos)
  todosRef.current = todos

  const reload = useCallback(() => {
    listTodos()
      .then(setTodos)
      .catch((e) => setError(message(e)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(reload, [reload])

  /** Apply `change` right away, then save; reload from the DB if saving fails. */
  const run = useCallback(
    async (change: (prev: Todo[]) => Todo[], save: () => Promise<void>) => {
      setTodos((prev) => change(prev).sort(byPosition))
      try {
        await save()
        setError(null)
      } catch (e) {
        setError(message(e))
        reload()
      }
    },
    [reload],
  )

  const add = useCallback(async (title: string, dueOn: string | null) => {
    try {
      const todo = await createTodo(title, dueOn)
      setTodos((prev) => [todo, ...prev].sort(byPosition))
      setError(null)
    } catch (e) {
      setError(message(e))
    }
  }, [])

  const edit = useCallback(
    (id: number, input: Pick<Todo, "title" | "dueOn">) =>
      run(
        (prev) => prev.map((t) => (t.id === id ? { ...t, ...input } : t)),
        () => updateTodo(id, input),
      ),
    [run],
  )

  const remove = useCallback(
    (id: number) =>
      run(
        (prev) => prev.filter((t) => t.id !== id),
        () => deleteTodo(id),
      ),
    [run],
  )

  const clearDone = useCallback(
    () => run((prev) => prev.filter((t) => t.status !== "done"), deleteDoneTodos),
    [run],
  )

  /** Save the board after a drag: every todo's column and order. */
  const moveTodos = useCallback(
    (board: Board) => {
      const previous = todosRef.current
      return run(
        (prev) => applyBoard(prev, board),
        () => saveBoard(board, previous),
      )
    },
    [run],
  )

  /** Move to the top of another column (the card's checkbox: todo <-> done). */
  const setStatus = useCallback(
    (id: number, status: TodoStatus) => {
      const board = boardOf(todosRef.current)
      for (const column of STATUSES) board[column] = board[column].filter((x) => x !== id)
      board[status].unshift(id)
      return moveTodos(board)
    },
    [moveTodos],
  )

  return { todos, loading, error, add, edit, setStatus, remove, clearDone, moveTodos }
}

export type TodosApi = ReturnType<typeof useTodos>
