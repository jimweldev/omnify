import { useState } from "react";
import { z } from "zod";
import { describeAge, type Person } from "../lib/family";
import Avatar from "./Avatar";
import { buttonClass, primaryButtonClass } from "./buttons";
import Dialog from "./Dialog";
import { submitWith, useAppForm, validationLogic } from "./form";
import SearchInput from "./SearchInput";

/** With fewer people than this, searching is not needed. */
const SEARCH_FROM = 9;

interface Props {
  people: Person[];
  /** Saves who changed. Resolves to false if that failed. */
  onSave: (changed: Person[]) => Promise<boolean>;
  onClose: () => void;
}

/** Chooses who the collapsed tree is about. */
export default function FocusDialog({ people, onSave, onClose }: Props) {
  const [search, setSearch] = useState("");
  const form = useAppForm({
    defaultValues: { ids: people.filter(({ focus }) => focus).map(({ id }) => id) },
    validationLogic,
    validators: { onDynamic: z.object({ ids: z.array(z.string()) }) },
    onSubmit: async ({ value: { ids } }) => {
      const changed = people
        .filter(({ id, focus }) => focus !== ids.includes(id))
        .map((person) => ({ ...person, focus: !person.focus }));
      if (await onSave(changed)) onClose();
    },
  });
  const query = search.trim().toLowerCase();
  const shown = people
    .filter(({ name, nickname }) => `${name}\n${nickname}`.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Dialog title="Focus members" atTop onClose={onClose}>
      <form noValidate onSubmit={submitWith(form)}>
        <div className="px-6 pb-5">
          <p className="mb-4 text-sm text-muted">
            The tree starts with them and their parents, partners and children. You can extend it
            from there. Siblings open from their parents.
          </p>
          {people.length >= SEARCH_FROM && (
            <div
              className="mb-3"
              onKeyDown={(event) => {
                // Looking for someone must not save the form.
                if (event.key === "Enter") event.preventDefault();
              }}
            >
              <SearchInput label="Search family" value={search} onChange={setSearch} />
            </div>
          )}
          <form.AppField name="ids">
            {(field) => (
              <ul className="-mx-2 max-h-[min(20rem,40vh)] overflow-y-auto">
                {shown.map((person) => (
                  <li key={person.id}>
                    <label className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-hover">
                      <input
                        type="checkbox"
                        className="size-3.5 shrink-0 accent-ink"
                        checked={field.state.value.includes(person.id)}
                        onChange={({ target }) =>
                          field.handleChange((ids) =>
                            target.checked
                              ? [...ids, person.id]
                              : ids.filter((id) => id !== person.id),
                          )
                        }
                      />
                      <Avatar person={person} size={32} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{person.name}</span>
                        <span className="block text-xs text-muted">{describeAge(person)}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </form.AppField>
          {!shown.length && <p className="text-sm text-muted">Nobody matches "{search}".</p>}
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
