import { z } from "zod";
import type { Folder } from "../lib/notes";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { required, submitWith, useAppForm, validationLogic } from "./form";

interface Props {
  /** The folder to edit, or null to add one. */
  folder: Folder | null;
  /** Every folder, so no two get the same name. */
  folders: Folder[];
  onSave: (name: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

export default function FolderDialog({ folder, folders, onSave, onDelete, onClose }: Props) {
  const isNew = (name: string) =>
    !folders.some(
      (other) => other.id !== folder?.id && other.name.toLowerCase() === name.toLowerCase(),
    );
  const form = useAppForm({
    defaultValues: { name: folder?.name ?? "" },
    validationLogic,
    validators: {
      onDynamic: z.object({
        name: required("Enter a name").refine(isNew, "There is already a folder with this name"),
      }),
    },
    onSubmit: ({ value }) => onSave(value.name.trim()),
  });

  return (
    <Dialog title={folder ? "Edit folder" : "New folder"} onClose={onClose}>
      <form noValidate onSubmit={submitWith(form)}>
        <div className="px-6 pb-6">
          <form.AppField name="name">
            {(field) => <field.Input label="Name" data-autofocus autoComplete="off" />}
          </form.AppField>
          {folder && (
            <p className="mt-3 text-sm text-muted">Deleting the folder keeps its notes.</p>
          )}
        </div>
        <div className="flex gap-2 border-t border-line px-6 py-4">
          <button type="submit" className={primaryButtonClass}>
            Save
          </button>
          <button type="button" className={buttonClass} onClick={onClose}>
            Cancel
          </button>
          {folder && (
            <button
              type="button"
              className={`ml-auto text-work-text ${buttonClass}`}
              onClick={onDelete}
            >
              Delete folder
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
