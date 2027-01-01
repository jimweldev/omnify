import { z } from "zod";
import { ENTRY_LABEL, type Entry, type EntryKind } from "../lib/family";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import Field, { inputClass } from "./Field";
import { errorOf, required, submitWith, useAppForm, validationLogic } from "./form";
import PartialDate, { partialDate } from "./PartialDate";

const SCHEMA = z.object({
  id: z.string(),
  kind: z.custom<EntryKind>(),
  title: required("Enter what it is"),
  date: partialDate,
  ongoing: z.boolean(),
  notes: z.string(),
});

const EMPTY: Omit<Entry, "id"> = {
  kind: "condition",
  title: "",
  date: "",
  ongoing: false,
  notes: "",
};

const PLACEHOLDER: Record<EntryKind, string> = {
  condition: "Such as asthma",
  medicine: "Name and dose",
  surgery: "Such as appendix removed",
  vaccine: "Such as tetanus",
  checkup: "Such as blood test",
};

interface Props {
  /** The entry to edit, or null to add one. */
  entry: Entry | null;
  /** Resolves to false if it couldn't be saved. */
  onSave: (entry: Entry) => Promise<boolean>;
  onDelete: () => void;
  onClose: () => void;
}

export default function HistoryDialog({ entry, onSave, onDelete, onClose }: Props) {
  const form = useAppForm({
    defaultValues: entry ?? { ...EMPTY, id: "" },
    validationLogic,
    validators: { onDynamic: SCHEMA },
    onSubmit: async ({ value }) => {
      const canBeOngoing = value.kind === "condition" || value.kind === "medicine";
      const saved = await onSave({
        ...value,
        id: entry?.id ?? crypto.randomUUID(),
        title: value.title.trim(),
        ongoing: canBeOngoing && value.ongoing,
      });
      if (saved) onClose();
    },
  });

  return (
    <Dialog title={entry ? "Edit medical history" : "Add to medical history"} onClose={onClose}>
      <form noValidate autoComplete="off" spellCheck={false} onSubmit={submitWith(form)}>
        <div className="space-y-5 px-6 pb-6">
          <form.AppField name="kind">
            {(field) => (
              <Field label="Type">
                <select
                  className={inputClass}
                  value={field.state.value}
                  onChange={({ target }) => field.handleChange(target.value as EntryKind)}
                >
                  {Object.entries(ENTRY_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </form.AppField>
          <form.Subscribe selector={({ values }) => values.kind}>
            {(kind) => (
              <>
                <form.AppField name="title">
                  {(field) => (
                    <field.Input label="What" placeholder={PLACEHOLDER[kind]} data-autofocus />
                  )}
                </form.AppField>
                <form.AppField name="date">
                  {(field) => (
                    <PartialDate
                      label={kind === "condition" || kind === "medicine" ? "Since" : "Date"}
                      value={field.state.value}
                      error={errorOf(field.state)}
                      onChange={field.handleChange}
                    />
                  )}
                </form.AppField>
                {(kind === "condition" || kind === "medicine") && (
                  <form.AppField name="ongoing">
                    {(field) => (
                      <label className="flex w-fit items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="size-3.5 accent-ink"
                          checked={field.state.value}
                          onChange={({ target }) => field.handleChange(target.checked)}
                        />
                        {kind === "medicine" ? "Still takes it" : "Still has it"}
                      </label>
                    )}
                  </form.AppField>
                )}
              </>
            )}
          </form.Subscribe>
          <form.AppField name="notes">
            {(field) => <field.TextArea label="Notes" rows={3} />}
          </form.AppField>
        </div>
        <div className="flex gap-2 border-t border-line px-6 py-4">
          <button type="submit" className={primaryButtonClass}>
            Save
          </button>
          <button type="button" className={buttonClass} onClick={onClose}>
            Cancel
          </button>
          {entry && (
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
