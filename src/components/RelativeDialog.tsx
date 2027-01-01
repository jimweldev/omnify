import { z } from "zod";
import {
  candidates,
  EMPTY_PERSON,
  link,
  PARENT_LABEL,
  type ParentKind,
  type Person,
  type Relation,
} from "../lib/family";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import Field, { inputClass } from "./Field";
import { submitWith, useAppForm, validationLogic } from "./form";

/** The option for someone who isn't in the family yet. Ids are UUIDs, so it can't be one. */
const NEW = "new";

const SCHEMA = z
  .object({
    otherId: z.string(),
    name: z.string(),
    kind: z.custom<ParentKind>(),
    separated: z.boolean(),
  })
  .refine(({ otherId, name }) => otherId !== NEW || name.trim(), {
    path: ["name"],
    message: "Enter a name",
  });

const LABEL: Record<Relation, string> = { parent: "parent", partner: "partner", child: "child" };

interface Props {
  people: Person[];
  person: Person;
  relation: Relation;
  /** Saves these in order. Resolves to false if that failed. */
  onSave: (changed: Person[]) => Promise<boolean>;
  onClose: () => void;
}

export default function RelativeDialog({ people, person, relation, onSave, onClose }: Props) {
  const choices = candidates(people, person, relation).sort((a, b) => a.name.localeCompare(b.name));
  const form = useAppForm({
    defaultValues: {
      otherId: NEW,
      name: "",
      kind: "birth" as ParentKind,
      separated: false,
    },
    validationLogic,
    validators: { onDynamic: SCHEMA },
    onSubmit: async ({ value }) => {
      const existing = choices.find(({ id }) => id === value.otherId);
      const other: Person = existing ?? {
        ...EMPTY_PERSON,
        id: crypto.randomUUID(),
        name: value.name.trim(),
      };
      const changed = link(person, other, relation, value);
      // A new person has to be saved too, before the one who refers to them.
      const saved = await onSave(
        existing || changed.id === other.id ? [changed] : [other, changed],
      );
      if (saved) onClose();
    },
  });

  return (
    <Dialog title={`Add a ${LABEL[relation]} of ${person.name}`} onClose={onClose}>
      <form noValidate autoComplete="off" spellCheck={false} onSubmit={submitWith(form)}>
        <div className="space-y-5 px-6 pb-6">
          {!!choices.length && (
            <form.AppField name="otherId">
              {(field) => (
                <Field label="Who">
                  <select
                    data-autofocus
                    className={inputClass}
                    value={field.state.value}
                    onChange={({ target }) => field.handleChange(target.value)}
                  >
                    <option value={NEW}>Someone new</option>
                    {choices.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </form.AppField>
          )}
          <form.Subscribe selector={({ values }) => values.otherId}>
            {(otherId) =>
              otherId === NEW && (
                <form.AppField name="name">
                  {(field) => (
                    <field.Input label="Name" {...(!choices.length && { "data-autofocus": true })} />
                  )}
                </form.AppField>
              )
            }
          </form.Subscribe>
          {relation === "partner" ? (
            <form.AppField name="separated">
              {(field) => (
                <label className="flex w-fit items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-3.5 accent-ink"
                    checked={field.state.value}
                    onChange={({ target }) => field.handleChange(target.checked)}
                  />
                  Separated or divorced
                </label>
              )}
            </form.AppField>
          ) : (
            <form.AppField name="kind">
              {(field) => (
                <Field label="How">
                  <select
                    className={inputClass}
                    value={field.state.value}
                    onChange={({ target }) => field.handleChange(target.value as ParentKind)}
                  >
                    {Object.entries(PARENT_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </form.AppField>
          )}
        </div>
        <div className="flex gap-2 border-t border-line px-6 py-4">
          <button type="submit" className={primaryButtonClass}>
            Add
          </button>
          <button type="button" className={buttonClass} onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
