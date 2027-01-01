import { expect, test } from "vitest";
import { describeDays } from "./daily";
import { pomodoroAt, upcoming } from "./pomodoro";
import { daysLeft } from "./trash";

const at = (time: string) => new Date(`2027-01-04T${time}`);

test("work and breaks follow the clock", () => {
  expect(pomodoroAt(at("09:00:00"))).toMatchObject({ phase: "work", timeLeft: "25:00" });
  expect(pomodoroAt(at("09:24:59"))).toMatchObject({ phase: "work", timeLeft: "00:01" });
  expect(pomodoroAt(at("09:25:00"))).toMatchObject({ phase: "break", timeLeft: "05:00" });
  expect(pomodoroAt(at("09:59:59"))).toMatchObject({ phase: "break", timeLeft: "00:01" });
  expect(upcoming(at("09:56:10"), 2).map(({ startsAt }) => startsAt)).toEqual([
    at("10:00:00"),
    at("10:25:00"),
  ]);
});

test("describes the days of a daily task", () => {
  expect(describeDays(0b1111111)).toBe("Every day");
  expect(describeDays(0b0011111)).toBe("Weekdays");
  expect(describeDays(0b1100000)).toBe("Weekends");
  expect(describeDays(0b0000101)).toBe("Mon, Wed");
});

test("counts the days left in the trash", () => {
  const deleted = at("09:00:00");
  expect(daysLeft(deleted, deleted.getTime())).toBe(30);
  expect(daysLeft(deleted, at("10:00:00").getTime())).toBe(30);
  expect(daysLeft(deleted, new Date("2027-02-02T10:00:00").getTime())).toBe(1);
  expect(daysLeft(deleted, new Date("2027-03-01T10:00:00").getTime())).toBe(0);
});
