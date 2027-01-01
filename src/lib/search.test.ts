import { expect, test } from "vitest";
import { search, type SearchItem } from "./search";

const note = (id: string, title: string, text: string): SearchItem => ({
  kind: "note",
  id,
  title,
  text,
  detail: text,
});
const items: SearchItem[] = [
  note("text", "Shopping", `${"filler ".repeat(40)}buy Green tea ${"filler ".repeat(40)}`),
  note("title", "Green tea", "how to make it"),
  { kind: "todo", id: "todo", title: "Drink tea", text: "", detail: "To do" },
];
const ids = (query: string) => search(items, query).map(({ id }) => id);

test("finds every word, titles first", () => {
  expect(ids("tea")).toEqual(["title", "todo", "text"]);
  expect(ids("  TEA green ")).toEqual(["title", "text"]);
  expect(ids("shopping tea")).toEqual(["text"]);
  expect(ids("coffee")).toEqual([]);
  expect(ids("  ")).toEqual([]);
});

test("shows the text around the match", () => {
  const [result] = search(items, "green shopping");
  expect(result.detail).toContain("buy Green tea");
  expect(result.detail).toMatch(/^….*…$/);
  expect(search(items, "drink")[0].detail).toBe("To do");
});
