import { expect, test } from "vitest";
import { replay, type Square } from "./chess";
import { readPreferences } from "./chessPreferences";
import { afterPremoves, premoveTargets, type Premove } from "./chessPremoves";

const piecesAfter = (text: string) => {
  const { positions } = replay(text.split(" ").filter(Boolean));
  return positions[positions.length - 1].pieces;
};
const reach = (text: string, color: "w" | "b", from: Square) =>
  (premoveTargets(piecesAfter(text), color).get(from) ?? []).map(({ to }) => to).sort();

test("premoves can go through and onto other pieces", () => {
  expect(reach("", "b", "b8")).toEqual(["a6", "c6", "d7"]);
  expect(reach("", "b", "a8")).toHaveLength(14);
  expect(reach("", "b", "e7")).toEqual(["d6", "e5", "e6", "f6"]);
  expect(reach("e4", "b", "e2")).toEqual([]);
  expect(reach("e4 e5", "w", "e4")).toEqual(["d5", "e5", "f5"]);
});

test("premoves can castle until the king or rook has moved", () => {
  expect(reach("", "w", "e1")).toEqual(["c1", "d1", "d2", "e2", "f1", "f2", "g1"]);
  expect(reach("h4 a5 Rh3 a4", "w", "e1")).not.toContain("g1");
});

test("shows the board as if the premoves were played", () => {
  const queue: Premove[] = [
    { from: "e1", to: "g1" },
    { from: "g1", to: "h1" },
  ];
  const pieces = afterPremoves(piecesAfter("e4 e5 Nf3 Nc6 Bc4 Bc5"), queue);
  const at = (id: string) => pieces.find((piece) => piece.id === id)?.square;
  expect([at("e1"), at("h1")]).toEqual(["h1", "f1"]);

  const promoted = afterPremoves(piecesAfter(""), [{ from: "a2", to: "a8", promotion: "n" }]);
  expect(promoted).toHaveLength(31);
  expect(promoted.find(({ square }) => square === "a8")).toMatchObject({ id: "a2", type: "n" });
  // A piece that was taken in the meantime can't move.
  expect(afterPremoves(piecesAfter(""), [{ from: "e4", to: "e5" }])).toHaveLength(32);
});

test("keeps saved preferences that still make sense", () => {
  const saved = { board: "wood", sounds: false, animation: "warp", volume: "loud", old: 1 };
  expect(readPreferences(JSON.stringify(saved))).toMatchObject({
    board: "wood",
    sounds: false,
    animation: "normal",
    volume: 100,
    premoves: true,
  });
  for (const broken of [null, "null", "{"]) expect(readPreferences(broken).board).toBe("green");
});
