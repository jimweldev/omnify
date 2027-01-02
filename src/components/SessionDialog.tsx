import { z } from "zod";
import type { Session } from "../lib/cubeTimes";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { required, submitWith, useAppForm, validationLogic } from "./form";

interface Props {
  /** The session to edit, or null to add one. */
  session: Session | null;
  /** Every session, so no two get the same name. */
  sessions: Session[];
  onSave: (name: string) => void;
  onClose: () => void;
}

export default function SessionDialog({ session, sessions, onSave, onClose }: Props) {
  const isNew = (name: string) =>
    !sessions.some(
      (other) => other.id !== session?.id && other.name.toLowerCase() === name.toLowerCase(),
    );
  const form = useAppForm({
    defaultValues: { name: session?.name ?? "" },
    validationLogic,
    validators: {
      onDynamic: z.object({
        name: required("Enter a name").refine(isNew, "There is already a session with this name"),
      }),
    },
    onSubmit: ({ value }) => onSave(value.name.trim()),
  });

  return (
    <Dialog title={session ? "Rename session" : "New session"} onClose={onClose}>
      <form noValidate onSubmit={submitWith(form)}>
        <div className="px-6 pb-6">
          <form.AppField name="name">
            {(field) => <field.Input label="Name" data-autofocus autoComplete="off" />}
          </form.AppField>
        </div>
        <div className="flex gap-2 border-t border-line px-6 py-4">
          <button type="submit" className={primaryButtonClass}>
            Save
          </button>
          <button type="button" className={buttonClass} onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
