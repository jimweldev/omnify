import { expect, test } from "vitest";
import { applyMoves, faceOf, randomScramble, SOLVED, turnToward } from "./cube";

const play = (text: string) => applyMoves(SOLVED, text.split(" "));
const repeat = (text: string, times: number) => play(Array(times).fill(text).join(" "));

test("turns like a real cube", () => {
  expect(repeat("R U R' U'", 6)).toEqual(SOLVED);
  expect(repeat("R U R' U'", 3)).not.toEqual(SOLVED);
  expect(repeat("R U", 105)).toEqual(SOLVED);
  expect(repeat("R U", 63)).not.toEqual(SOLVED);
  expect(play("M")).toEqual(play("L' R x'"));
  expect(play("E")).toEqual(play("D' U y'"));
  expect(play("S")).toEqual(play("F' B z"));
  // R takes the front to the top, and U takes the front to the left.
  expect(faceOf(play("R")[8])).toBe("F");
  expect(faceOf(play("U")[36])).toBe("F");
  expect(faceOf(play("F")[9])).toBe("U");
});

test("scrambles without wasted turns", () => {
  const moves = randomScramble();
  expect(moves).toHaveLength(20);
  moves.slice(1).forEach((move, index) => expect(move[0]).not.toBe(moves[index][0]));
  expect(applyMoves(SOLVED, moves)).not.toEqual(SOLVED);
});

test("turns the layer that is dragged", () => {
  // The front, on the right: up is R, and the top row to the left is U.
  expect(turnToward([1, 0, 1], [0, 0, 1], [0, 1, 0])).toBe("R");
  expect(turnToward([0, 1, 1], [0, 0, 1], [-1, 0, 0])).toBe("U");
  expect(turnToward([1, 1, 0], [0, 1, 0], [0, 0, -1])).toBe("R");
  expect(turnToward([0, 1, 1], [0, 1, 0], [1, 0, 0])).toBe("F");
  expect(turnToward([0, 0, 1], [0, 0, 1], [0, -1, 0])).toBe("M");
});
