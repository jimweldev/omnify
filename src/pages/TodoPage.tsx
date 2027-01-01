import { useCallback, useEffect, useRef, useState } from "react";
import { DragDropProvider, type DragOverEvent } from "@dnd-kit/react";
import { Plus } from "lucide-react";
import { primaryButtonClass } from "../components/buttons";
import TodoColumn from "../components/TodoColumn";
import TodoDialog from "../components/TodoDialog";
import {
  addTodo,
  loadBoard,
  renameTodo,
  saveOrder,
  STATUS_LABEL,
  STATUSES,
  type Board,
  type Todo,
} from "../lib/todos";
import { reveal } from "../lib/reveal";
import { showError, showTrashed } from "../lib/toast";
import { moveToTrash, onRestored, type TrashRef } from "../lib/trash";

/** The vertical middle of a card on screen. */
function middleOf(id: string) {
  const rect = document.querySelector(`[data-item-id="${id}"]`)?.getBoundingClientRect();
  return rect ? rect.top + rect.height / 2 : Infinity;
}

/**
 * Moves the dragged task to the pointer: below every card whose middle is above it.
 * dnd kit's own `move` helper only looks at the pointer when the card under it changes,
 * and sends a card dropped on a column's empty space to the top or bottom.
 */
function placeDragged(board: Board, { source, target, position }: DragOverEvent["operation"]) {
  if (!source || !target) return board;
  const from = STATUSES.find((status) => board[status].some(({ id }) => id === source.id));
  const to = STATUSES.find(
    (status) => status === target.id || board[status].some(({ id }) => id === target.id),
  );
  if (!from || !to) return board;

  const oldIndex = board[from].findIndex(({ id }) => id === source.id);
  const others = board[to].filter(({ id }) => id !== source.id);
  const index = others.filter(({ id }) => middleOf(id) < position.current.y).length;
  if (from === to && index === oldIndex) return board;

  return {
    ...board,
    [from]: board[from].filter(({ id }) => id !== source.id),
    [to]: [...others.slice(0, index), board[from][oldIndex], ...others.slice(index)],
  };
}

/** Applies a change to every column. */
const mapColumns = (board: Board, change: (todos: Todo[]) => Todo[]): Board => ({
  todo: change(board.todo),
  doing: change(board.doing),
  done: change(board.done),
});

/** `found` is the task to show after a search. */
export default function TodoPage({ found }: { found: TrashRef | null }) {
  const [board, setBoard] = useState<Board | null>(null);
  // Adds a task unless `todo` is set.
  const [dialog, setDialog] = useState<{ todo: Todo | null } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The newest board, for drag events that arrive before React has rendered again.
  const latest = useRef<Board | null>(null);
  const beforeDrag = useRef<Board | null>(null);

  const show = useCallback((next: Board) => {
    latest.current = next;
    setBoard(next);
  }, []);

  const load = useCallback(
    () =>
      loadBoard().then(
        (saved) => {
          show(saved);
          setError(null);
        },
        (reason) => setError(`Couldn't load your tasks: ${reason}`),
      ),
    [show],
  );

  useEffect(() => {
    load();
    return onRestored(load);
  }, [load]);

  const loaded = board !== null;
  useEffect(() => {
    if (loaded && found) reveal(found.id);
  }, [loaded, found]);

  function followDrag(operation: DragOverEvent["operation"]) {
    if (!latest.current) return;
    const next = placeDragged(latest.current, operation);
    if (next !== latest.current) show(next);
  }

  /** Shows a change right away, then saves it. Goes back to what is saved if that fails. */
  async function update(next: Board, save: () => Promise<void>) {
    show(next);
    try {
      await save();
    } catch (reason) {
      showError(`Couldn't save the change: ${reason}`);
      await load();
    }
  }

  if (!board) {
    return error ? (
      <p role="alert" className="p-8 text-sm text-work-text select-text">
        {error}
      </p>
    ) : null;
  }

  /** Adds the task, or renames it if one is being edited. */
  function handleSave(current: Board, title: string) {
    const todo = { id: dialog?.todo?.id ?? crypto.randomUUID(), title };
    if (dialog?.todo) {
      const rename = (item: Todo) => (item.id === todo.id ? todo : item);
      update(
        mapColumns(current, (todos) => todos.map(rename)),
        () => renameTodo(todo),
      );
    } else {
      update({ ...current, todo: [todo, ...current.todo] }, () => addTodo(todo));
    }
    setDialog(null);
  }

  function handleDelete(current: Board, id: string) {
    update(
      mapColumns(current, (todos) => todos.filter((item) => item.id !== id)),
      async () => {
        await moveToTrash("todo", id);
        showTrashed("Task", { kind: "todo", id });
      },
    );
    setDialog(null);
  }

  return (
    <div className="flex h-full flex-col p-6">
      <div className="flex items-center justify-between">
        <h1 className="px-1 font-display text-3xl font-semibold">Todo</h1>
        <button
          type="button"
          className={`flex items-center gap-2 ${primaryButtonClass}`}
          onClick={() => setDialog({ todo: null })}
        >
          <Plus size={16} aria-hidden="true" />
          Add task
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 px-1 text-sm text-work-text select-text">
          {error}
        </p>
      )}

      <DragDropProvider
        onDragStart={({ operation }) => {
          setDraggingId(String(operation.source?.id));
          beforeDrag.current = latest.current;
        }}
        onDragOver={(event) => {
          event.preventDefault(); // The board is sorted here, not by dnd kit.
          followDrag(event.operation);
        }}
        onDragMove={(event) => followDrag(event.operation)}
        onDragEnd={(event) => {
          setDraggingId(null);
          if (!event.canceled) followDrag(event.operation);
          const before = beforeDrag.current;
          const after = latest.current;
          if (!before || !after) return;
          if (event.canceled) show(before);
          else if (after !== before) update(after, () => saveOrder(after));
        }}
      >
        <div className="mt-5 grid min-h-0 flex-1 grid-cols-3 gap-3">
          {STATUSES.map((status) => (
            <TodoColumn
              key={status}
              status={status}
              label={STATUS_LABEL[status]}
              todos={board[status]}
              onEdit={(todo) => setDialog({ todo })}
              draggingId={draggingId}
            />
          ))}
        </div>
      </DragDropProvider>

      {dialog && (
        <TodoDialog
          todo={dialog.todo}
          onClose={() => setDialog(null)}
          onSave={(title) => handleSave(board, title)}
          onDelete={() => dialog.todo && handleDelete(board, dialog.todo.id)}
        />
      )}
    </div>
  );
}
