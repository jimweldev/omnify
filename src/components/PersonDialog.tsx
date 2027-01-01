import { useRef, useState } from "react";
import { z } from "zod";
import {
  BLOOD_TYPES,
  EMPTY_PERSON,
  GENDER_LABEL,
  isBefore,
  readPhoto,
  type Gender,
  type Person,
} from "../lib/family";
import { showError } from "../lib/toast";
import Avatar from "./Avatar";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import Field, { inputClass } from "./Field";
import { errorOf, required, submitWith, useAppForm, validationLogic } from "./form";
import PartialDate, { partialDate } from "./PartialDate";

const SCHEMA = z
  .object({
    id: z.string(),
    name: required("Enter a name"),
    nickname: z.string(),
    gender: z.custom<Gender>(),
    birth: partialDate,
    deceased: z.boolean(),
    death: partialDate,
    bloodType: z.string(),
    allergies: z.string(),
    notes: z.string(),
    photo: z.string(),
    focus: z.boolean(),
    parents: z.custom<Person["parents"]>(),
    partners: z.custom<Person["partners"]>(),
    history: z.custom<Person["history"]>(),
  })
  .refine(({ birth, death }) => !isBefore(death, birth), {
    path: ["death"],
    message: "This is before the date of birth",
    when: () => true,
  });

interface Props {
  /** The person to edit, or null to add one. */
  person: Person | null;
  /** Resolves to false if it couldn't be saved. */
  onSave: (person: Person) => Promise<boolean>;
  onClose: () => void;
}

export default function PersonDialog({ person, onSave, onClose }: Props) {
  const photoInput = useRef<HTMLInputElement>(null);
  const [id] = useState(() => person?.id ?? crypto.randomUUID());
  const form = useAppForm({
    defaultValues: person ?? { ...EMPTY_PERSON, id },
    validationLogic,
    validators: { onDynamic: SCHEMA },
    onSubmit: async ({ value }) => {
      const saved = await onSave({
        ...value,
        id,
        name: value.name.trim(),
        nickname: value.nickname.trim(),
        allergies: value.allergies.trim(),
        death: value.deceased ? value.death : "",
      });
      if (saved) onClose();
    },
  });

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    try {
      form.setFieldValue("photo", await readPhoto(file));
    } catch (reason) {
      showError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  return (
    <Dialog title={person ? `Edit ${person.name}` : "Add person"} onClose={onClose}>
      <form noValidate autoComplete="off" spellCheck={false} onSubmit={submitWith(form)}>
        <div className="space-y-5 px-6 pb-6">
          <form.Subscribe selector={({ values }) => values}>
            {({ name, photo, gender }) => (
              <div className="flex items-center gap-3">
                <Avatar person={{ name, photo, gender }} size={64} />
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => photoInput.current?.click()}
                >
                  {photo ? "Change photo…" : "Add photo…"}
                </button>
                {photo && (
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => form.setFieldValue("photo", "")}
                  >
                    Remove
                  </button>
                )}
              </div>
            )}
          </form.Subscribe>
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            hidden
            aria-label="Photo"
            onChange={({ target }) => {
              pickPhoto(target.files?.[0]);
              target.value = "";
            }}
          />
          <form.AppField name="name">
            {(field) => <field.Input label="Name" data-autofocus />}
          </form.AppField>
          <div className="grid grid-cols-2 gap-4">
            <form.AppField name="nickname">
              {(field) => <field.Input label="Nickname" />}
            </form.AppField>
            <form.AppField name="gender">
              {(field) => (
                <Field label="Gender">
                  <select
                    className={inputClass}
                    value={field.state.value}
                    onChange={({ target }) => field.handleChange(target.value as Gender)}
                  >
                    {Object.entries(GENDER_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </form.AppField>
            <form.AppField name="birth">
              {(field) => (
                <PartialDate
                  label="Date of birth"
                  value={field.state.value}
                  error={errorOf(field.state)}
                  onChange={field.handleChange}
                />
              )}
            </form.AppField>
            <div>
              <form.Subscribe selector={({ values }) => values.deceased}>
                {(deceased) =>
                  deceased && (
                    <form.AppField name="death">
                      {(field) => (
                        <PartialDate
                          label="Date of death"
                          value={field.state.value}
                          error={errorOf(field.state)}
                          onChange={field.handleChange}
                        />
                      )}
                    </form.AppField>
                  )
                }
              </form.Subscribe>
              <form.AppField name="deceased">
                {(field) => (
                  <label
                    className={`flex w-fit items-center gap-2 text-sm ${field.state.value ? "mt-1.5" : "mt-9"}`}
                  >
                    <input
                      type="checkbox"
                      className="size-3.5 accent-ink"
                      checked={field.state.value}
                      onChange={({ target }) => {
                        field.handleChange(target.checked);
                        // A hidden date must not stop the form from being saved.
                        if (!target.checked) form.setFieldValue("death", "");
                      }}
                    />
                    Has died
                  </label>
                )}
              </form.AppField>
            </div>
            <form.AppField name="bloodType">
              {(field) => (
                <Field label="Blood type">
                  <select
                    className={inputClass}
                    value={field.state.value}
                    onChange={({ target }) => field.handleChange(target.value)}
                  >
                    <option value="">Not known</option>
                    {BLOOD_TYPES.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                </Field>
              )}
            </form.AppField>
            <form.AppField name="allergies">
              {(field) => <field.Input label="Allergies" placeholder="Such as penicillin" />}
            </form.AppField>
          </div>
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
        </div>
      </form>
    </Dialog>
  );
}
