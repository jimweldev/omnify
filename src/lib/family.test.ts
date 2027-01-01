import { expect, test } from "vitest";
import {
  addParents,
  addPartner,
  candidates,
  describeAge,
  EMPTY_PERSON,
  isBefore,
  likelyPartner,
  missingParent,
  otherParents,
  relativesOf,
  unlink,
  upcomingBirthdays,
  type Person,
} from "./family";
import { closeRelatives, collapse, focusFamily, reveal } from "./familyFocus";
import { CARD_HEIGHT, CARD_WIDTH, layoutTree } from "./familyTree";

const person = (id: string, changes: Partial<Person> = {}): Person => ({
  ...EMPTY_PERSON,
  id,
  name: id,
  ...changes,
});
const child = (id: string, ...parents: string[]) =>
  person(id, { parents: parents.map((parent) => ({ id: parent, kind: "birth" })) });
const partner = (id: string) => [{ id, separated: false }];
const names = (list: { person: Person }[]) => list.map(({ person }) => person.id);

test("describes ages", () => {
  const age = (changes: Partial<Person>) => describeAge(person("a", changes), "2027-05-03");
  expect(age({ birth: "1990-05-03" })).toBe("37 years old");
  expect(age({ birth: "1990-05-04" })).toBe("36 years old");
  expect(age({ birth: "2026-04-01" })).toBe("1 year old");
  expect(age({ birth: "1947" })).toBe("About 80 years old");
  expect(age({ birth: "1940-01-01", deceased: true, death: "2011-06-01" })).toBe("Died at 71");
  expect(age({ birth: "1940", deceased: true, death: "2011-06-01" })).toBe("Died at about 71");
  expect(age({ deceased: true })).toBe("Died");
  expect(age({})).toBe("");
});

test("compares dates that may be only a year", () => {
  expect(isBefore("2001", "2001-05-01")).toBe(false);
  expect(isBefore("2000", "2001-05-01")).toBe(true);
  expect(isBefore("2001-04-30", "2001-05-01")).toBe(true);
  expect(isBefore("", "2001")).toBe(false);
});

test("finds upcoming birthdays", () => {
  const people = [
    person("later", { birth: "1990-01-20" }),
    person("today", { birth: "1980-12-28" }),
    person("leap", { birth: "2000-02-29" }),
    person("year", { birth: "1950" }),
    person("gone", { birth: "1950-12-29", deceased: true }),
  ];
  const found = (now: string) =>
    upcomingBirthdays(people, 30, new Date(`${now}T15:00`)).map(
      ({ person, days, turns }) => `${person.id} ${days} ${turns}`,
    );
  expect(found("2026-12-28")).toEqual(["today 0 46", "later 23 37"]);
  expect(found("2027-02-28")).toEqual(["leap 0 27"]);
  expect(found("2028-02-28")).toEqual(["leap 1 28"]);
});

const FAMILY = [
  person("lolo", { partners: partner("lola") }),
  person("lola"),
  child("dad", "lolo", "lola"),
  child("aunt", "lolo", "lola"),
  person("mom", { partners: partner("dad") }),
  child("me", "dad", "mom"),
  child("half", "mom", "ex"),
  person("ex"),
  child("cousin", "aunt"),
];

test("works out relatives", () => {
  const of = (id: string) => relativesOf(FAMILY, FAMILY.find((other) => other.id === id) as Person);
  expect(names(of("dad").partners)).toEqual(["mom"]);
  expect(names(of("mom").partners)).toEqual(["dad"]);
  expect(names(of("mom").children)).toEqual(["me", "half"]);
  expect(of("me").siblings.map(({ person, half }) => [person.id, half])).toEqual([["half", true]]);
  expect(of("dad").siblings.map(({ person, half }) => [person.id, half])).toEqual([["aunt", false]]);
});

test("never offers someone who would become their own ancestor", () => {
  const offered = (id: string, relation: "parent" | "child") =>
    candidates(FAMILY, FAMILY.find((other) => other.id === id) as Person, relation).map(
      (other) => other.id,
    );
  expect(offered("lolo", "parent")).toEqual(["mom", "half", "ex"]);
  expect(offered("me", "child")).toEqual(["aunt", "half", "ex", "cousin"]);
});

test("adds and removes relatives", () => {
  const [a, b] = [person("a"), person("b")];
  const related = addParents(b, [{ id: "a", kind: "step" }]);
  expect(related.parents).toEqual([{ id: "a", kind: "step" }]);
  expect(addParents(related, [{ id: "a", kind: "birth" }])).toEqual(related);
  expect(unlink(a, related)).toEqual([b]);
  const couple = addPartner(a, "b", true);
  expect(couple.partners).toEqual([{ id: "b", separated: true }]);
  expect(unlink(b, couple)).toEqual([a]);
});

const member = (id: string) => FAMILY.find((other) => other.id === id) as Person;
const ids = (people: Person[]) => people.map(({ id }) => id);

test("suggests the other parent", () => {
  expect(likelyPartner(FAMILY, member("dad"))?.id).toBe("mom");
  expect(likelyPartner(FAMILY, member("aunt"))).toBeUndefined();
  // Only known from their child.
  expect(likelyPartner(FAMILY, member("ex"))?.id).toBe("mom");
  const separated = [addPartner(person("a"), "b", true), person("b")];
  expect(likelyPartner(separated, separated[1])).toBeUndefined();

  expect(ids(otherParents(FAMILY, member("mom")))[0]).toBe("dad");
  expect(ids(otherParents(FAMILY, member("mom")))).not.toContain("mom");
  expect(otherParents(FAMILY, member("aunt"), member("me"))).toEqual([]);
  // Her own descendants can't be her parents.
  const offered = ids(otherParents(FAMILY, member("ex"), member("lola")));
  expect(offered).toContain("mom");
  for (const id of ["lola", "dad", "me", "cousin"]) expect(offered).not.toContain(id);
});

test("offers siblings who can share the parents", () => {
  expect(ids(candidates(FAMILY, member("me"), "sibling"))).toEqual(["ex", "cousin"]);
});

test("finds children who still miss a parent", () => {
  const people = [
    person("mom"),
    child("me", "mom"),
    child("sis", "mom"),
    child("bro", "mom", "ex"),
    person("ex"),
  ];
  const [mom, me] = people;
  expect(ids(missingParent(people, me, "parent"))).toEqual(["sis"]);
  expect(ids(missingParent(people, mom, "partner"))).toEqual(["me", "sis"]);
  expect(ids(missingParent(people, mom, "partner", people[2]))).toEqual(["me"]);
  expect(missingParent(people, mom, "child")).toEqual([]);
});

/** Checks what must hold for any family. */
function checkTree(people: Person[]) {
  const tree = layoutTree(people);
  expect(tree.cards.size).toBe(people.length);
  const cards = [...tree.cards.values()];
  cards.forEach((a, index) => {
    expect(a.x).toBeGreaterThanOrEqual(-0.01);
    expect(a.x + CARD_WIDTH).toBeLessThanOrEqual(tree.width + 0.01);
    expect(a.y + CARD_HEIGHT).toBeLessThanOrEqual(tree.height + 0.01);
    for (const b of cards.slice(index + 1)) {
      const apart = Math.abs(a.x - b.x) >= CARD_WIDTH || Math.abs(a.y - b.y) >= CARD_HEIGHT;
      expect(apart).toBe(true);
    }
  });
  expect(tree.lines.every(({ path }) => !path.includes("NaN"))).toBe(true);
  return (id: string) => tree.cards.get(id) as { x: number; y: number };
}

test("puts generations in rows, with parents over their children", () => {
  const at = checkTree(FAMILY);
  expect(at("lolo").y).toBe(at("lola").y);
  expect(at("dad").y).toBe(at("mom").y);
  expect(at("dad").y).toBe(at("aunt").y);
  expect(at("dad").y).toBeGreaterThan(at("lolo").y);
  expect(at("me").y).toBeGreaterThan(at("dad").y);
  expect(at("me").y).toBe(at("cousin").y);

  const small = checkTree([
    person("a", { partners: partner("b") }),
    person("b"),
    { ...child("young", "a", "b"), birth: "2010" },
    { ...child("old", "a", "b"), birth: "2001" },
  ]);
  expect(small("old").x).toBeLessThan(small("young").x);
  expect(small("a").x + small("b").x).toBeCloseTo(small("old").x + small("young").x);
});

/** The vertical parts of every line, as x, top and bottom. */
const verticals = (people: Person[]) =>
  layoutTree(people).lines.map(({ path }) =>
    [...path.matchAll(/M([\d.]+) ([\d.]+)V([\d.]+)/g)].map((part) => part.slice(1).map(Number)),
  );

test("never makes two families' lines look like one", () => {
  const families = [
    FAMILY,
    [
      person("g1", { partners: partner("g2") }),
      person("g2"),
      child("marco", "g1", "g2"),
      child("carla", "g1", "g2"),
      person("elena", { partners: partner("victor") }),
      person("victor"),
      child("maya", "marco", "elena"),
      child("noah", "elena", "victor"),
      { ...child("daniel", "teresa", "jorge"), partners: partner("maya") },
      person("teresa"),
      person("jorge"),
      child("ines", "carla"),
      child("lia", "maya", "daniel"),
    ],
  ];
  for (const family of families) {
    const lines = verticals(family);
    lines.forEach((line, index) => {
      for (const other of lines.slice(index + 1)) {
        for (const [x, top, bottom] of line) {
          for (const [otherX, otherTop, otherBottom] of other) {
            const apart = Math.abs(x - otherX) >= 8 || bottom < otherTop || otherBottom < top;
            expect(apart).toBe(true);
          }
        }
      }
    });
  }
});

test("lays out large, separate and impossible families", () => {
  expect(layoutTree([]).cards.size).toBe(0);
  checkTree(Array.from({ length: 9 }, (_, index) => person(`loose${index}`)));
  checkTree([child("a", "b"), child("b", "a"), child("c", "c")]);

  const large: Person[] = [];
  for (let index = 0; index < 150; index += 1) {
    const parents = index > 10 ? [index * 7, index * 5 + 1].map((n) => `p${n % (index - 5)}`) : [];
    large.push({
      ...child(`p${index}`, ...new Set(parents)),
      partners: index % 3 ? [] : partner(`p${(index + 40) % 150}`),
    });
  }
  checkTree(large);
});

/** Two grandparents with three children, a cousin, in-laws and someone unrelated. */
const bigFamily = (...focus: string[]) =>
  [
    person("gran", { partners: partner("grandpa") }),
    person("grandpa"),
    child("dad", "gran", "grandpa"),
    child("uncle", "gran", "grandpa"),
    child("aunt", "gran", "grandpa"),
    person("mom", { partners: partner("dad") }),
    child("me", "dad", "mom"),
    child("sister", "dad", "mom"),
    child("cousin", "uncle", "wife"),
    person("wife"),
    child("wifemom"),
    person("spouse", { partners: partner("me") }),
    child("kid", "me", "ex"),
    person("ex"),
    person("stranger"),
  ].map((someone) =>
    someone.id === "wife"
      ? { ...someone, parents: [{ id: "wifemom", kind: "birth" as const }] }
      : { ...someone, focus: focus.includes(someone.id) },
  );

test("starts with the focus members and their close relatives", () => {
  const people = bigFamily("me");
  const close = closeRelatives(people);
  const { visible, hidden, collapsible } = focusFamily(people, close, []);
  expect([...visible].sort()).toEqual(["dad", "ex", "kid", "me", "mom", "spouse"]);
  // The sister opens from the parents.
  expect(hidden).toEqual(new Map([["dad", 3], ["mom", 1]]));
  expect(focusFamily(people, close, ["mom"]).visible).toContain("sister");
  // Or from nobody, if they are in the trash.
  const orphans = people.filter(({ id }) => id !== "dad" && id !== "mom");
  expect(focusFamily(orphans, closeRelatives(orphans), []).visible).toContain("sister");
  expect(collapsible.size).toBe(0);
});

test("connects focus members with the people between them", () => {
  const people = bigFamily("kid", "cousin", "stranger");
  const { visible } = focusFamily(people, closeRelatives(people), []);
  for (const id of ["me", "dad", "mom", "gran", "grandpa", "uncle", "wife", "stranger"]) {
    expect(visible).toContain(id);
  }
  expect(visible).not.toContain("aunt");
  expect(visible).not.toContain("sister");
});

test("extends and collapses the tree", () => {
  const people = bigFamily("me");
  const close = closeRelatives(people);
  const show = (extended: string[]) => focusFamily(people, close, extended);
  expect(show(["dad"]).hidden).toEqual(new Map([["gran", 2], ["grandpa", 2]]));
  expect(show(["dad", "gran"]).hidden).toEqual(new Map([["uncle", 2]]));
  // Nobody is extended from someone who is hidden.
  expect(show(["uncle"]).visible.size).toBe(show([]).visible.size);
  expect(show(["dad", "gran", "uncle"]).visible).toContain("wife");
  expect(show(["dad", "gran", "uncle"]).collapsible).toEqual(new Set(["dad", "gran", "uncle"]));
  expect(collapse(people, close, ["dad", "gran", "uncle"], "dad")).toEqual([]);
  expect(collapse(people, close, ["dad", "gran", "uncle"], "uncle")).toEqual(["dad", "gran"]);
});

test("extends just enough to reach someone", () => {
  const people = bigFamily("me");
  const close = closeRelatives(people);
  expect(reveal(people, close, [], "spouse")).toEqual([]);
  expect(reveal(people, close, [], "sister")).toEqual(["dad"]);
  expect(reveal(people, close, [], "wifemom")).toEqual(["dad", "gran", "uncle", "wife"]);
  expect(reveal(people, close, [], "stranger")).toBeNull();
  expect(focusFamily(people, close, [], "stranger").visible).toContain("stranger");
});
