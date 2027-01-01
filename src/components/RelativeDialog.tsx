import { useRef, useState } from "react";
import { useSelector } from "@tanstack/react-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  addParents,
  addPartner,
  candidates,
  EMPTY_PERSON,
  GENDER_LABEL,
  likelyPartner,
  missingParent,
  otherParents,
  PARENT_LABEL,
  relativesOf,
  type Gender,
  type ParentKind,
  type Person,
  type Relation,
} from "../lib/family";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import Field, { FieldError, inputClass } from "./Field";
import { errorOf, required, submitWith, useAppForm, validationLogic } from "./form";
import PartialDate, { partialDate } from "./PartialDate";

/** The option for someone who isn't in the family yet. Ids are UUIDs, so it can't be one. */
const NEW = "new";
/** The option for a child whose other parent isn't known. */
const NONE = "";

const NEW_PERSON = z.object({ name: required("Enter a name"), birth: partialDate });

const KINDS = Object.entries(PARENT_LABEL) as [ParentKind, string][];
const GENDERS = Object.entries(GENDER_LABEL) as [Gender, string][];

interface CheckProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function Check({ label, checked, onChange }: CheckProps) {
  return (
    <label className="flex w-fit items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="size-3.5 accent-ink"
        checked={checked}
        onChange={({ target }) => onChange(target.checked)}
      />
      {label}
    </label>
  );
}

interface KindProps {
  label: string;
  value: ParentKind;
  onChange: (kind: ParentKind) => void;
}

function KindSelect({ label, value, onChange }: KindProps) {
  return (
    <Field label={label}>
      <select
        className={inputClass}
        value={value}
        onChange={({ target }) => onChange(target.value as ParentKind)}
      >
        {KINDS.map(([kind, text]) => (
          <option key={kind} value={kind}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );
}

interface Props {
  people: Person[];
  person: Person;
  relation: Relation;
  /** Saves these in order. Resolves to false if that failed. */
  onSave: (changed: Person[]) => Promise<boolean>;
  onClose: () => void;
}

export default function RelativeDialog({ people, person, relation, onSave, onClose }: Props) {
  const element = useRef<HTMLFormElement>(null);
  /** Whether to stay open for the next child. Set by the button that submits the form. */
  const addAnother = useRef(false);
  // Changes for every child, so the date starts over.
  const [round, setRound] = useState(0);

  const choices = candidates(people, person, relation).sort((a, b) => a.name.localeCompare(b.name));
  const sharedParents = relativesOf(people, person).parents.filter(({ kind }) => kind !== "step");

  const [defaultValues] = useState(() => {
    // The other parent is often the partner of the one who is already there.
    let suggested: Person | undefined;
    if (relation === "partner") suggested = likelyPartner(people, person);
    if (relation === "parent" && sharedParents.length === 1) {
      suggested = likelyPartner(people, sharedParents[0].person);
    }
    return {
      otherId: choices.find(({ id }) => id === suggested?.id)?.id ?? NEW,
      name: "",
      gender: "unset" as Gender,
      birth: "",
      kind: "birth" as ParentKind,
      secondId: likelyPartner(people, person)?.id ?? NONE,
      secondKind: "birth" as ParentKind,
      separated: false,
      /** By id. What isn't in here has its default. */
      checks: {} as Record<string, boolean>,
    };
  });

  const schema = z
    .object({
      otherId: z.string(),
      name: z.string(),
      gender: z.custom<Gender>(),
      birth: z.string(),
      kind: z.custom<ParentKind>(),
      secondId: z.string(),
      secondKind: z.custom<ParentKind>(),
      separated: z.boolean(),
      checks: z
        .record(z.string(), z.boolean())
        .refine(
          (checks) =>
            relation !== "sibling" ||
            sharedParents.some((parent) => checks[parent.person.id] ?? true),
          "Choose at least one parent",
        ),
    })
    .superRefine(({ otherId, name, birth }, context) => {
      // For someone who is already in the family, these are hidden.
      if (otherId !== NEW) return;
      const result = NEW_PERSON.safeParse({ name, birth });
      for (const { path, message } of result.error?.issues ?? []) {
        context.addIssue({ code: "custom", path, message });
      }
    });

  const form = useAppForm({
    defaultValues,
    validationLogic,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      const existing = choices.find(({ id }) => id === value.otherId);
      const other: Person = existing ?? {
        ...EMPTY_PERSON,
        id: crypto.randomUUID(),
        name: value.name.trim(),
        gender: value.gender,
        birth: value.birth,
      };
      const link = (id: string) => ({ id, kind: value.kind });
      let changed: Person[];
      if (relation === "child") {
        const second = otherParents(people, person, existing).find(
          ({ id }) => id === value.secondId,
        );
        changed = [
          addParents(other, [
            link(person.id),
            ...(second ? [{ id: second.id, kind: value.secondKind }] : []),
          ]),
        ];
      } else if (relation === "sibling") {
        const shared = sharedParents.filter((parent) => value.checks[parent.person.id] ?? true);
        changed = [addParents(other, shared.map((parent) => link(parent.person.id)))];
      } else {
        const also = missingParent(people, person, relation, existing).filter(
          ({ id }) => value.checks[id] ?? relation === "parent",
        );
        changed = [
          // Someone new has to be saved before the people who refer to them.
          ...(existing ? [] : [other]),
          relation === "parent"
            ? addParents(person, [link(other.id)])
            : addPartner(person, other.id, value.separated),
          ...also.map((child) =>
            addParents(child, [relation === "parent" ? link(other.id) : { id: other.id, kind: "birth" }]),
          ),
        ];
      }
      if (!(await onSave(changed))) return;
      if (!addAnother.current) {
        onClose();
        return;
      }
      toast.success(`${other.name} added`);
      form.reset(
        { ...value, otherId: NEW, name: "", gender: "unset", birth: "" },
        { keepDefaultValues: true },
      );
      setRound((current) => current + 1);
      requestAnimationFrame(() =>
        element.current?.querySelector<HTMLElement>("[data-name]")?.focus(),
      );
    },
  });

  const { otherId, secondId } = useSelector(form.store, ({ values }) => values);
  const existing = choices.find(({ id }) => id === otherId);
  const seconds = relation === "child" ? otherParents(people, person, existing) : [];
  const second = seconds.find(({ id }) => id === secondId);
  const missing = missingParent(people, person, relation, existing);

  const checkboxes = (legend: string, options: Person[], byDefault: boolean) => (
    <form.AppField name="checks">
      {(field) => (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
          <div className="space-y-1.5">
            {options.map(({ id, name }) => (
              <Check
                key={id}
                label={name}
                checked={field.state.value[id] ?? byDefault}
                onChange={(checked) => field.handleChange({ ...field.state.value, [id]: checked })}
              />
            ))}
          </div>
          <FieldError message={errorOf(field.state)} />
        </fieldset>
      )}
    </form.AppField>
  );

  return (
    <Dialog title={`Add a ${relation} of ${person.name}`} onClose={onClose}>
      <form
        ref={element}
        noValidate
        autoComplete="off"
        spellCheck={false}
        onSubmit={submitWith(form)}
      >
        <div className="space-y-5 px-6 pb-6">
          {!!choices.length && (
            <form.AppField name="otherId">
              {(field) => (
                <Field label="Who">
                  <select
                    {...(defaultValues.otherId !== NEW && { "data-autofocus": true })}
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
          {otherId === NEW && (
            <>
              <form.AppField name="name">
                {(field) => <field.Input label="Name" data-autofocus data-name />}
              </form.AppField>
              <div className="grid grid-cols-2 gap-4">
                <form.AppField name="gender">
                  {(field) => (
                    <Field label="Gender">
                      <select
                        className={inputClass}
                        value={field.state.value}
                        onChange={({ target }) => field.handleChange(target.value as Gender)}
                      >
                        {GENDERS.map(([value, label]) => (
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
                      key={round}
                      label="Date of birth"
                      value={field.state.value}
                      error={errorOf(field.state)}
                      onChange={field.handleChange}
                    />
                  )}
                </form.AppField>
              </div>
            </>
          )}

          {!!seconds.length && (
            <form.AppField name="secondId">
              {(field) => (
                <Field label="Other parent">
                  <select
                    className={inputClass}
                    value={second?.id ?? NONE}
                    onChange={({ target }) => field.handleChange(target.value)}
                  >
                    <option value={NONE}>Not known</option>
                    {seconds.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </form.AppField>
          )}
          {relation === "sibling" &&
            checkboxes(
              "Parents they share",
              sharedParents.map((parent) => parent.person),
              true,
            )}

          {relation === "partner" ? (
            <form.AppField name="separated">
              {(field) => (
                <Check
                  label="Separated or divorced"
                  checked={field.state.value}
                  onChange={field.handleChange}
                />
              )}
            </form.AppField>
          ) : (
            <div className={second ? "grid grid-cols-2 gap-4" : ""}>
              <form.AppField name="kind">
                {(field) => (
                  <KindSelect
                    label={second ? `Child of ${person.name}` : "How"}
                    value={field.state.value}
                    onChange={field.handleChange}
                  />
                )}
              </form.AppField>
              {second && (
                <form.AppField name="secondKind">
                  {(field) => (
                    <KindSelect
                      label={`Child of ${second.name}`}
                      value={field.state.value}
                      onChange={field.handleChange}
                    />
                  )}
                </form.AppField>
              )}
            </div>
          )}
          {!!missing.length && checkboxes("Also a parent of", missing, relation === "parent")}
        </div>
        <div className="flex gap-2 border-t border-line px-6 py-4">
          <button
            type="submit"
            className={primaryButtonClass}
            onClick={() => {
              addAnother.current = false;
            }}
          >
            Add
          </button>
          {(relation === "child" || relation === "sibling") && (
            <button
              type="submit"
              className={buttonClass}
              onClick={() => {
                addAnother.current = true;
              }}
            >
              Add and add another
            </button>
          )}
          <button type="button" className={buttonClass} onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
