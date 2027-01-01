import { useState, type ReactNode } from "react";
import { Pencil, Plus, Printer, Star, Trash2, X } from "lucide-react";
import {
  describeAge,
  ENTRY_LABEL,
  formatDate,
  GENDER_LABEL,
  PARENT_LABEL,
  relativesOf,
  unlink,
  type Entry,
  type Person,
  type Relation,
} from "../lib/family";
import Avatar from "./Avatar";
import { iconButtonClass } from "./buttons";
import HistoryDialog from "./HistoryDialog";
import MedicalSummary from "./MedicalSummary";
import RelativeDialog from "./RelativeDialog";

/** Newest first. Without a date, last. */
export const sortHistory = (history: Entry[]) =>
  [...history].sort((a, b) => b.date.localeCompare(a.date));

export const describeEntry = ({ kind, date, ongoing }: Entry) =>
  [
    ENTRY_LABEL[kind],
    date && `${kind === "condition" || kind === "medicine" ? "since " : ""}${formatDate(date)}`,
    ongoing && "ongoing",
  ]
    .filter(Boolean)
    .join(", ");

/** Such as "Born May 3, 1990. Died in 2011." */
export function describeLife({ birth, deceased, death }: Person) {
  const day = (date: string) => `${date.length > 4 ? "" : "in "}${formatDate(date)}`;
  return [birth && `Born ${day(birth)}.`, deceased && death && `Died ${day(death)}.`]
    .filter(Boolean)
    .join(" ");
}

interface SectionProps {
  title: string;
  /** What the button adds. */
  add?: { label: string; onClick: () => void };
  children: ReactNode;
}

function Section({ title, add, children }: SectionProps) {
  return (
    <section className="mt-6">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold">{title}</h3>
        {add && (
          <button
            type="button"
            aria-label={add.label}
            data-tooltip={add.label}
            className="grid size-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink"
            onClick={add.onClick}
          >
            <Plus size={16} />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

interface Props {
  people: Person[];
  person: Person;
  onOpen: (id: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Saves these in order. Resolves to false if that failed. */
  onSave: (changed: Person[]) => Promise<boolean>;
  onClose: () => void;
}

/** Everything about one person. */
export default function PersonPanel({
  people,
  person,
  onOpen,
  onEdit,
  onDelete,
  onSave,
  onClose,
}: Props) {
  const [adding, setAdding] = useState<Relation | null>(null);
  // Adds an entry unless `entry` is set.
  const [history, setHistory] = useState<{ entry: Entry | null } | null>(null);
  const { parents, partners, children, siblings } = relativesOf(people, person);

  const relative = (other: Person, detail: string, removable = true) => (
    <li key={other.id} className="group flex items-center rounded-lg hover:bg-hover">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left"
        onClick={() => onOpen(other.id)}
      >
        <Avatar person={other} size={28} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{other.name}</span>
          {detail && <span className="block text-xs text-muted">{detail}</span>}
        </span>
      </button>
      {removable && (
        <button
          type="button"
          aria-label={`${other.name} is not related this way`}
          data-tooltip="Remove this link"
          className="mr-1 grid size-7 shrink-0 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:text-ink focus-visible:opacity-100"
          onClick={() => onSave(unlink(person, other))}
        >
          <X size={15} />
        </button>
      )}
    </li>
  );

  const relatives = (title: string, relation: Relation, items: ReactNode[]) => (
    <Section
      title={title}
      add={{ label: `Add a ${relation}`, onClick: () => setAdding(relation) }}
    >
      {items.length ? <ul className="-mx-2 mt-1">{items}</ul> : null}
    </Section>
  );

  const life = describeLife(person);
  const age = describeAge(person);

  return (
    <aside
      aria-label={person.name}
      className="flex w-80 shrink-0 flex-col border-l border-line select-text"
    >
      <div className="flex items-center justify-end gap-0.5 px-3 pt-3">
        <button
          type="button"
          aria-label="Focus member"
          aria-pressed={person.focus}
          data-tooltip={person.focus ? "Remove from focus members" : "Add to focus members"}
          className={iconButtonClass}
          onClick={() => onSave([{ ...person, focus: !person.focus }])}
        >
          <Star size={17} className={person.focus ? "fill-current text-ink" : ""} />
        </button>
        <button
          type="button"
          aria-label="Edit"
          data-tooltip="Edit"
          className={iconButtonClass}
          onClick={onEdit}
        >
          <Pencil size={17} />
        </button>
        <button
          type="button"
          aria-label="Print medical summary"
          data-tooltip="Print medical summary"
          className={iconButtonClass}
          onClick={() => window.print()}
        >
          <Printer size={17} />
        </button>
        <button
          type="button"
          aria-label="Delete"
          data-tooltip="Delete"
          className={iconButtonClass}
          onClick={onDelete}
        >
          <Trash2 size={17} />
        </button>
        <button
          type="button"
          aria-label="Close"
          data-tooltip="Close"
          className={iconButtonClass}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <div className="flex items-center gap-4">
          <Avatar person={person} size={64} />
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold wrap-anywhere">{person.name}</h2>
            {person.nickname && <p className="text-sm text-muted">"{person.nickname}"</p>}
          </div>
        </div>
        <p className="mt-3 text-sm">
          {[person.gender !== "unset" && GENDER_LABEL[person.gender], age]
            .filter(Boolean)
            .join(", ")}
        </p>
        {life && <p className="text-sm text-muted">{life}</p>}

        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-line px-4 py-3 text-sm">
          <dt className="text-muted">Blood type</dt>
          <dd className="font-medium">{person.bloodType || "Not recorded"}</dd>
          <dt className="text-muted">Allergies</dt>
          <dd className="font-medium wrap-anywhere">{person.allergies || "Not recorded"}</dd>
        </dl>

        <Section
          title="Medical history"
          add={{ label: "Add to medical history", onClick: () => setHistory({ entry: null }) }}
        >
          {person.history.length ? (
            <ul className="-mx-2 mt-1">
              {sortHistory(person.history).map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-hover"
                    onClick={() => setHistory({ entry })}
                  >
                    <span className="block text-sm font-medium wrap-anywhere">{entry.title}</span>
                    <span className="block text-xs text-muted">{describeEntry(entry)}</span>
                    {entry.notes && (
                      <span className="mt-0.5 block text-xs wrap-anywhere whitespace-pre-line">
                        {entry.notes}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted">Nothing yet.</p>
          )}
        </Section>

        {relatives(
          "Parents",
          "parent",
          parents.map(({ person: other, kind }) =>
            relative(other, kind === "birth" ? "" : PARENT_LABEL[kind]),
          ),
        )}
        {relatives(
          "Partners",
          "partner",
          partners.map(({ person: other, separated }) =>
            relative(other, separated ? "Separated" : ""),
          ),
        )}
        {relatives(
          "Children",
          "child",
          children.map(({ person: other, kind }) =>
            relative(other, kind === "birth" ? "" : PARENT_LABEL[kind]),
          ),
        )}
        {parents.some(({ kind }) => kind !== "step") ? (
          relatives(
            "Siblings",
            "sibling",
            siblings.map(({ person: other, half }) =>
              relative(other, half ? "Half sibling" : "", false),
            ),
          )
        ) : (
          <Section title="Siblings">
            <p className="mt-1 text-sm text-muted">Add a parent first.</p>
          </Section>
        )}

        {person.notes && (
          <Section title="Notes">
            <p className="mt-1 text-sm wrap-anywhere whitespace-pre-line">{person.notes}</p>
          </Section>
        )}
      </div>

      <MedicalSummary person={person} />
      {adding && (
        <RelativeDialog
          people={people}
          person={person}
          relation={adding}
          onSave={onSave}
          onClose={() => setAdding(null)}
        />
      )}
      {history && (
        <HistoryDialog
          entry={history.entry}
          onSave={(entry) =>
            onSave([
              {
                ...person,
                history: [...person.history.filter(({ id }) => id !== entry.id), entry],
              },
            ])
          }
          onDelete={async () => {
            const rest = person.history.filter(({ id }) => id !== history.entry?.id);
            if (await onSave([{ ...person, history: rest }])) setHistory(null);
          }}
          onClose={() => setHistory(null)}
        />
      )}
    </aside>
  );
}
