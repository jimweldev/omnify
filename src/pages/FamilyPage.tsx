import { useCallback, useEffect, useState } from "react";
import { Cake, List, Network, Plus, Star, UserRoundCog, Users } from "lucide-react";
import Avatar from "../components/Avatar";
import { buttonClass, iconButtonClass, primaryButtonClass } from "../components/buttons";
import FamilyTree from "../components/FamilyTree";
import FocusDialog from "../components/FocusDialog";
import PersonDialog from "../components/PersonDialog";
import PersonPanel from "../components/PersonPanel";
import SearchInput from "../components/SearchInput";
import Segmented from "../components/Segmented";
import { useFocusedFamily, type Scope } from "../components/useFocusedFamily";
import {
  describeAge,
  GENDER_LABEL,
  listFamily,
  savePerson,
  upcomingBirthdays,
  type Birthday,
  type Person,
} from "../lib/family";
import { showError, showTrashed } from "../lib/toast";
import { moveToTrash, onRestored, type TrashRef } from "../lib/trash";

type View = "list" | "tree";
const VIEWS: { value: View; label: string; Icon: typeof List }[] = [
  { value: "list", label: "List", Icon: List },
  { value: "tree", label: "Tree", Icon: Network },
];
const SCOPES: { value: Scope; label: string; Icon: typeof List }[] = [
  { value: "focus", label: "Focus", Icon: Star },
  { value: "everyone", label: "Everyone", Icon: Users },
];
const VIEW_KEY = "family.view";
const BIRTHDAY_DAYS = 30;

function describeBirthday({ person, days, turns }: Birthday) {
  const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return `${person.name} turns ${turns} ${when}`;
}

/** `found` is the person to open after a search. */
export default function FamilyPage({ found }: { found: TrashRef | null }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [unreadable, setUnreadable] = useState(0);
  const [view, setView] = useState<View>(() =>
    localStorage.getItem(VIEW_KEY) === "tree" ? "tree" : "list",
  );
  const [selectedId, setSelectedId] = useState<string | undefined>(found?.id);
  // Adds someone unless `person` is set.
  const [dialog, setDialog] = useState<{ person: Person | null } | null>(null);
  const [choosingFocus, setChoosingFocus] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Looking through the list must not extend the tree.
  const family = useFocusedFamily(people, view === "tree" ? selectedId : undefined, () =>
    setSelectedId(undefined),
  );

  const load = useCallback(
    () =>
      listFamily().then(
        (family) => {
          setPeople(family.people);
          setUnreadable(family.unreadable);
          setError(null);
        },
        (reason) => setError(`Couldn't load your family: ${reason}`),
      ),
    [],
  );

  useEffect(() => {
    load();
    return onRestored(load);
  }, [load]);

  useEffect(() => {
    if (found) setSelectedId(found.id);
  }, [found]);

  async function save(changed: Person[]) {
    try {
      for (const person of changed) await savePerson(person);
    } catch (reason) {
      showError(`Couldn't save the change: ${reason}`);
      await load();
      return false;
    }
    setPeople((current) => {
      const updates = new Map(changed.map((person) => [person.id, person]));
      const known = (current ?? []).map((person) => {
        const update = updates.get(person.id);
        updates.delete(person.id);
        return update ?? person;
      });
      return [...known, ...updates.values()];
    });
    return true;
  }

  async function remove({ id }: Person) {
    try {
      if (await moveToTrash("person", id)) showTrashed("Person", { kind: "person", id });
    } catch (reason) {
      showError(`Couldn't delete this person: ${reason}`);
    }
    setSelectedId(undefined);
    await load();
  }

  const selected = people?.find(({ id }) => id === selectedId);
  const query = search.trim().toLowerCase();
  const shown = people
    ?.filter(({ name, nickname }) => `${name}\n${nickname}`.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name));
  const birthdays = upcomingBirthdays(people ?? [], BIRTHDAY_DAYS);

  const addButton = (
    <button
      type="button"
      className={`flex items-center gap-2 ${primaryButtonClass}`}
      onClick={() => setDialog({ person: null })}
    >
      <Plus size={16} aria-hidden="true" />
      Add person
    </button>
  );

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-3 px-6 pt-6 pb-4">
          <h1 className="mr-auto font-display text-3xl font-semibold">Family</h1>
          {!!people?.length && (
            <>
              <Segmented
                label="View"
                value={view}
                options={VIEWS}
                onChange={(next) => {
                  setView(next);
                  localStorage.setItem(VIEW_KEY, next);
                }}
              />
              {addButton}
            </>
          )}
        </div>
        {view === "tree" && !!people?.length && (
          <div className="flex items-center gap-2 px-6 pb-4">
            {family.hasFocus ? (
              <>
                <Segmented
                  label="Show"
                  value={family.scope}
                  options={SCOPES}
                  onChange={family.setScope}
                />
                <button
                  type="button"
                  aria-label="Choose focus members"
                  data-tooltip="Choose focus members"
                  className={iconButtonClass}
                  onClick={() => setChoosingFocus(true)}
                >
                  <UserRoundCog size={18} />
                </button>
              </>
            ) : (
              <button
                type="button"
                className={`flex items-center gap-2 ${buttonClass}`}
                onClick={() => setChoosingFocus(true)}
              >
                <Star size={16} aria-hidden="true" />
                Focus members
              </button>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="px-6 pb-4 text-sm text-work-text select-text">
            {error}
          </p>
        )}
        {!!unreadable && (
          <p className="px-6 pb-4 text-sm text-work-text">
            {unreadable === 1 ? "1 person" : `${unreadable} people`} can't be read on this PC. Import
            your vault file in Settings.
          </p>
        )}

        {people?.length === 0 && !unreadable && (
          <div className="m-auto flex flex-col items-center p-8 text-center">
            <Users size={36} strokeWidth={1.5} className="text-muted" aria-hidden="true" />
            <h2 className="mt-4 font-display text-lg font-semibold">No family members yet</h2>
            <p className="mt-1 mb-5 max-w-sm text-sm text-muted">
              Add yourself first, then your parents, partner and children from there. Everything is
              encrypted, and only your Windows account on this PC can read it.
            </p>
            {addButton}
          </div>
        )}

        {!!people?.length &&
          (view === "tree" ? (
            <FamilyTree
              // Starts again with all of it in view.
              key={family.focused ? "focus" : "everyone"}
              people={people}
              selectedId={selected?.id}
              onSelect={setSelectedId}
              focused={family.focused}
              onExtend={family.extend}
              onCollapse={family.collapse}
              onCollapseAll={family.collapseAll}
            />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
              {!!birthdays.length && (
                <ul
                  aria-label="Upcoming birthdays"
                  className="mb-4 space-y-1 rounded-xl border border-line px-4 py-3 text-sm"
                >
                  {birthdays.map((birthday) => (
                    <li key={birthday.person.id} className="flex items-center gap-2.5">
                      <Cake size={16} className="shrink-0 text-muted" aria-hidden="true" />
                      {describeBirthday(birthday)}
                    </li>
                  ))}
                </ul>
              )}
              <SearchInput label="Search family" value={search} onChange={setSearch} />
              {shown?.length ? (
                <ul className="mt-3 space-y-0.5">
                  {shown.map((person) => (
                    <li key={person.id}>
                      <button
                        type="button"
                        aria-current={selected?.id === person.id ? "true" : undefined}
                        onClick={() => setSelectedId(person.id)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${
                          selected?.id === person.id ? "bg-hover" : "hover:bg-hover/50"
                        }`}
                      >
                        <Avatar person={person} size={40} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{person.name}</span>
                          <span className="block text-sm text-muted">
                            {[
                              person.gender !== "unset" && GENDER_LABEL[person.gender],
                              describeAge(person),
                            ]
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-6 text-center text-sm text-muted">Nobody matches "{search}".</p>
              )}
            </div>
          ))}
      </div>

      {people && selected && (
        <PersonPanel
          key={selected.id}
          people={people}
          person={selected}
          onOpen={setSelectedId}
          onEdit={() => setDialog({ person: selected })}
          onDelete={() => remove(selected)}
          onSave={save}
          onClose={() => setSelectedId(undefined)}
        />
      )}

      {choosingFocus && people && (
        <FocusDialog people={people} onSave={save} onClose={() => setChoosingFocus(false)} />
      )}
      {dialog && (
        <PersonDialog
          person={dialog.person}
          onSave={async (person) => {
            const saved = await save([person]);
            if (saved) setSelectedId(person.id);
            return saved;
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
