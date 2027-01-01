import { CollisionPriority } from "@dnd-kit/abstract";
import { useDroppable } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { GripVertical, Pencil } from "lucide-react";
import type { Status, Todo } from "../lib/todos";

interface CardProps {
  todo: Todo;
  index: number;
  status: Status;
  onEdit: () => void;
}

function TodoCard({ todo, index, status, onEdit }: CardProps) {
  const { ref, handleRef, isDragging } = useSortable({
    id: todo.id,
    index,
    group: status,
    type: "todo",
    accept: "todo",
  });

  return (
    <div
      ref={ref}
      data-item-id={todo.id}
      className={`group flex items-start gap-1 rounded-lg border bg-surface px-1.5 py-2 text-sm ${
        isDragging ? "rotate-2 border-ink shadow-xl" : "border-line shadow-xs"
      }`}
    >
      <button
        ref={handleRef}
        type="button"
        aria-label={`Move ${todo.title}`}
        data-tooltip="Drag to move"
        className="grid h-6 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted hover:bg-hover hover:text-ink"
      >
        <GripVertical size={14} />
      </button>
      <p
        className={`min-w-0 flex-1 py-0.5 wrap-anywhere ${
          status === "done" ? "text-muted line-through" : ""
        }`}
      >
        {todo.title}
      </p>
      <button
        type="button"
        aria-label={`Edit ${todo.title}`}
        data-tooltip="Edit"
        onClick={onEdit}
        className="grid size-6 shrink-0 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100"
      >
        <Pencil size={14} />
      </button>
    </div>
  );
}

interface Props {
  status: Status;
  label: string;
  todos: Todo[];
  onEdit: (todo: Todo) => void;
  /** The task being dragged, in any column. */
  draggingId: string | null;
}

export default function TodoColumn({ status, label, todos, onEdit, draggingId }: Props) {
  // The low priority lets cards win, so the column itself only matters where there are none.
  const { ref } = useDroppable({
    id: status,
    type: "column",
    accept: "todo",
    collisionPriority: CollisionPriority.Low,
  });

  // The dragged task is already listed in the column it would land in.
  const isTarget = todos.some(({ id }) => id === draggingId);

  return (
    <section
      ref={ref}
      aria-label={label}
      className={`flex min-h-0 min-w-0 flex-col rounded-xl bg-chrome ${
        isTarget ? "outline-2 outline-ink" : ""
      }`}
    >
      <h2 className="flex items-center justify-between px-4 pt-3 pb-2 text-sm font-semibold">
        {label}
        <span className="font-normal text-muted tabular-nums">{todos.length}</span>
      </h2>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pt-1 pb-2">
        {todos.map((todo, index) => (
          <TodoCard
            key={todo.id}
            todo={todo}
            index={index}
            status={status}
            onEdit={() => onEdit(todo)}
          />
        ))}
      </div>
    </section>
  );
}
