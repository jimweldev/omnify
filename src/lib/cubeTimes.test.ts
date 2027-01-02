import { expect, test } from "vitest";
import { averageOf, bestOf, formatTime, readSessions } from "./cubeTimes";

const times = (...all: number[]) => all.map((ms, index) => ({ ms, date: String(index) }));

test("writes times like a cube timer", () => {
  expect(formatTime(0)).toBe("0.00");
  expect(formatTime(9879)).toBe("9.87");
  expect(formatTime(59999)).toBe("59.99");
  expect(formatTime(62050)).toBe("1:02.05");
});

test("averages times without the best and the worst", () => {
  expect(averageOf(times(1000, 2000, 3000, 4000), 5)).toBeNull();
  const six = times(90000, 2000, 1000, 3000, 4000, 1);
  expect(averageOf(six, 5)).toBe(3000);
  expect(averageOf(six, 5, 1)).toBe(2000);
  expect(averageOf(six, 5, 2)).toBeNull();
  expect(averageOf(times(0, 99999, ...Array(10).fill(5000)), 12)).toBe(5000);
});

test("finds the best of what is known", () => {
  expect(bestOf([null, 3, 2, null])).toBe(2);
  expect(bestOf([null])).toBeNull();
});

test("puts times from before there were sessions in the first one", () => {
  const { current, all } = readSessions(JSON.stringify(times(1000)));
  expect(all).toEqual([{ id: current, name: "Session 1", times: times(1000) }]);
  expect(readSessions(null).all).toHaveLength(1);
  const saved = { current: "a", all: [{ id: "a", name: "OH", times: [] }] };
  expect(readSessions(JSON.stringify(saved))).toEqual(saved);
});
