import { useState, type FormEvent } from "react";
import type { Todo } from "../lib/todos";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import Field, { inputClass } from "./Field";

interface Props {
  /** The task to edit, or null to add one. */
  todo: Todo | null;
  onSave: (title: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

export default function TodoDialog({ todo, onSave, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(todo?.title ?? "");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (title.trim()) onSave(title.trim());
  }

  return (
    <Dialog title={todo ? "Edit task" : "Add task"} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="px-6 pb-6">
          <Field label="Task">
            <input
              data-autofocus
              required
              autoComplete="off"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="flex gap-2 border-t border-line px-6 py-4">
          <button type="submit" className={primaryButtonClass}>
            Save
          </button>
          <button type="button" className={buttonClass} onClick={onClose}>
            Cancel
          </button>
          {todo && (
            <button
              type="button"
              className={`ml-auto text-work-text ${buttonClass}`}
              onClick={onDelete}
            >
              Delete
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
