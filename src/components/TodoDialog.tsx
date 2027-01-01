import { z } from "zod";
import type { Todo } from "../lib/todos";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { required, submitWith, useAppForm, validationLogic } from "./form";

const SCHEMA = z.object({ title: required("Enter a task") });

interface Props {
  /** The task to edit, or null to add one. */
  todo: Todo | null;
  onSave: (title: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

export default function TodoDialog({ todo, onSave, onDelete, onClose }: Props) {
  const form = useAppForm({
    defaultValues: { title: todo?.title ?? "" },
    validationLogic,
    validators: { onDynamic: SCHEMA },
    onSubmit: ({ value }) => onSave(value.title.trim()),
  });

  return (
    <Dialog title={todo ? "Edit task" : "Add task"} onClose={onClose}>
      <form noValidate onSubmit={submitWith(form)}>
        <div className="px-6 pb-6">
          <form.AppField name="title">
            {(field) => <field.Input label="Task" data-autofocus autoComplete="off" />}
          </form.AppField>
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
