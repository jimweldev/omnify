import { invoke } from "@tauri-apps/api/core";

export type Gender = "unset" | "male" | "female" | "other";
export type ParentKind = "birth" | "adoptive" | "step";
export type EntryKind = "condition" | "medicine" | "surgery" | "vaccine" | "checkup";

/** Something in the medical history. */
export interface Entry {
  id: string;
  kind: EntryKind;
  title: string;
  date: string;
  ongoing: boolean;
  notes: string;
}

/** Dates are YYYY-MM-DD, or YYYY if only the year is known, or empty. */
export interface Person {
  id: string;
  name: string;
  nickname: string;
  gender: Gender;
  birth: string;
  deceased: boolean;
  death: string;
  bloodType: string;
  allergies: string;
  notes: string;
  /** A data URL, or empty. */
  photo: string;
  parents: { id: string; kind: ParentKind }[];
  /** Each couple is saved with only one of the two. */
  partners: { id: string; separated: boolean }[];
  history: Entry[];
}

export const EMPTY_PERSON: Omit<Person, "id"> = {
  name: "",
  nickname: "",
  gender: "unset",
  birth: "",
  deceased: false,
  death: "",
  bloodType: "",
  allergies: "",
  notes: "",
  photo: "",
  parents: [],
  partners: [],
  history: [],
};

export const GENDER_LABEL: Record<Gender, string> = {
  unset: "Not set",
  male: "Male",
  female: "Female",
  other: "Other",
};

export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export const PARENT_LABEL: Record<ParentKind, string> = {
  birth: "By birth",
  adoptive: "Adoptive",
  step: "Step",
};

export const ENTRY_LABEL: Record<EntryKind, string> = {
  condition: "Condition",
  medicine: "Medicine",
  surgery: "Surgery",
  vaccine: "Vaccine",
  checkup: "Checkup",
};

export interface Family {
  people: Person[];
  /** How many were saved on another PC, and can't be read here. */
  unreadable: number;
}

export const listFamily = () => invoke<Family>("family_list");
export const savePerson = (person: Person) =>
  invoke<void>("family_save", { id: person.id, person });

const PHOTO_SIDE = 256;

/** A small square from the middle of the picture, as a data URL. */
export async function readPhoto(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error(`Omnify can't read "${file.name}" as an image`);
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIDE;
  canvas
    .getContext("2d")
    ?.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      PHOTO_SIDE,
      PHOTO_SIDE,
    );
  image.close();
  return canvas.toDataURL("image/webp", 0.85);
}

/* Dates */

/** Today as YYYY-MM-DD, in local time. */
export function localDate(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const toDate = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
};

export const formatDate = (date: string) =>
  date.length > 4 ? toDate(date).toLocaleDateString(undefined, { dateStyle: "medium" }) : date;

/** Whether `a` is certainly before `b`, when either may be only a year. */
export function isBefore(a: string, b: string) {
  const length = Math.min(a.length, b.length);
  return length > 0 && a.slice(0, length) < b.slice(0, length);
}

/** In years, at death for someone who died. Null if it isn't known. */
export function ageOf({ birth, deceased, death }: Person, today = localDate()) {
  const end = deceased ? death : today;
  if (!birth || !end) return null;
  const years = Number(end.slice(0, 4)) - Number(birth.slice(0, 4));
  const exact = birth.length > 4 && end.length > 4;
  return { years: exact && end.slice(5) < birth.slice(5) ? years - 1 : years, exact };
}

/** Such as "34 years old", "About 80 years old" or "Died at 71". */
export function describeAge(person: Person, today = localDate()) {
  const age = ageOf(person, today);
  if (!age) return person.deceased ? "Died" : "";
  const years = `${age.exact ? "" : "about "}${age.years}`;
  if (person.deceased) return `Died at ${years}`;
  const text = `${years} ${age.years === 1 ? "year" : "years"} old`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface Birthday {
  person: Person;
  /** 0 is today. */
  days: number;
  turns: number;
}

/** Birthdays in the next days, soonest first. */
export function upcomingBirthdays(people: Person[], within: number, now = new Date()): Birthday[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const birthdays = people.flatMap((person) => {
    if (person.deceased || person.birth.length <= 4) return [];
    const [year, month, day] = person.birth.split("-").map(Number);
    const inYear = (next: number) => {
      const date = new Date(next, month - 1, day);
      // Without a 29 February, it is on the 28th.
      return date.getMonth() === month - 1 ? date : new Date(next, month, 0);
    };
    let next = inYear(today.getFullYear());
    if (next < today) next = inYear(today.getFullYear() + 1);
    // Rounded, because a day can be 23 or 25 hours.
    const days = Math.round((next.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
    const turns = next.getFullYear() - year;
    return days <= within && turns > 0 ? [{ person, days, turns }] : [];
  });
  return birthdays.sort((a, b) => a.days - b.days);
}

/* Relatives */

export interface Relatives {
  parents: { person: Person; kind: ParentKind }[];
  partners: { person: Person; separated: boolean }[];
  children: { person: Person; kind: ParentKind }[];
  /** Everyone with a parent in common. Step parents don't count. */
  siblings: { person: Person; half: boolean }[];
}

const byBirth = (a: { person: Person }, b: { person: Person }) =>
  (a.person.birth || "9999").localeCompare(b.person.birth || "9999");

const closeParents = ({ parents }: Person) =>
  parents.filter(({ kind }) => kind !== "step").map(({ id }) => id);

/** Links to people who are in the trash are left out. They come back with the person. */
export function relativesOf(people: Person[], person: Person): Relatives {
  const find = (id: string) => people.find((other) => other.id === id);
  const parentIds = closeParents(person);
  return {
    parents: person.parents.flatMap(({ id, kind }) => {
      const parent = find(id);
      return parent ? [{ person: parent, kind }] : [];
    }),
    partners: people.flatMap((other) => {
      const link =
        person.partners.find(({ id }) => id === other.id) ??
        other.partners.find(({ id }) => id === person.id);
      return link ? [{ person: other, separated: link.separated }] : [];
    }),
    children: people
      .flatMap((other) => {
        const link = other.parents.find(({ id }) => id === person.id);
        return link ? [{ person: other, kind: link.kind }] : [];
      })
      .sort(byBirth),
    siblings: people
      .flatMap((other) => {
        if (other.id === person.id) return [];
        const otherIds = closeParents(other);
        const shared = otherIds.filter((id) => parentIds.includes(id)).length;
        const half = shared === 1 && parentIds.length > 1 && otherIds.length > 1;
        return shared ? [{ person: other, half }] : [];
      })
      .sort(byBirth),
  };
}

/** Whether someone is a parent, grandparent and so on, of any kind. */
export function isAncestor(people: Person[], ancestorId: string, id: string) {
  const seen = new Set<string>();
  const waiting = [id];
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    for (const parent of people.find((person) => person.id === next)?.parents ?? []) {
      if (parent.id === ancestorId) return true;
      if (!seen.has(parent.id)) waiting.push(parent.id);
      seen.add(parent.id);
    }
  }
  return false;
}

export type Relation = "parent" | "partner" | "child";

/** The people who can still be added, so nobody becomes their own ancestor. */
export function candidates(people: Person[], person: Person, relation: Relation) {
  const { parents, partners, children } = relativesOf(people, person);
  const taken = new Set([...parents, ...partners, ...children].map((other) => other.person.id));
  return people.filter(({ id }) => {
    if (id === person.id || taken.has(id)) return false;
    if (relation === "parent") return !isAncestor(people, person.id, id);
    if (relation === "child") return !isAncestor(people, id, person.id);
    return true;
  });
}

/** The one who changes when two people become related. */
export function link(
  person: Person,
  other: Person,
  relation: Relation,
  { kind, separated }: { kind: ParentKind; separated: boolean },
): Person {
  if (relation === "partner") {
    return { ...person, partners: [...person.partners, { id: other.id, separated }] };
  }
  const [child, parent] = relation === "parent" ? [person, other] : [other, person];
  return { ...child, parents: [...child.parents, { id: parent.id, kind }] };
}

/** Everyone who changes when two people are no longer related. */
export function unlink(a: Person, b: Person): Person[] {
  const without = (person: Person, id: string): Person => ({
    ...person,
    parents: person.parents.filter((other) => other.id !== id),
    partners: person.partners.filter((other) => other.id !== id),
  });
  const has = (person: Person, id: string) =>
    [...person.parents, ...person.partners].some((other) => other.id === id);
  return [
    ...(has(a, b.id) ? [without(a, b.id)] : []),
    ...(has(b, a.id) ? [without(b, a.id)] : []),
  ];
}
