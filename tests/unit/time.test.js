import { it, expect } from "vitest";
import { duration, bounds, elapsed } from "@/features/time/duration";
it("clips overnight intervals to local days and excludes pauses", () => {
  const intervals = [
    { start: "2026-12-31T23:30:00+05:30", end: "2027-01-01T00:15:00+05:30" },
    { start: "2027-01-01T00:30:00+05:30" },
  ];
  const now = Date.parse("2027-01-01T01:00:00+05:30");
  const midnight = Date.parse("2027-01-01T00:00:00+05:30");
  expect(elapsed(duration(intervals, now))).toBe("01:15:00");
  expect(elapsed(duration(intervals, now, midnight))).toBe("00:45:00");
  expect(elapsed(duration(intervals, now, -Infinity, midnight))).toBe("00:30:00");
});
it("uses calendar weeks and months across year boundaries", () => {
  const week = bounds("2027-01-01", "Weekly");
  expect(new Date(week.start).getDay()).toBe(1);
  expect(new Date(week.start).getDate()).toBe(28);
  expect(new Date(week.end).getDate()).toBe(4);
  const month = bounds("2026-12-31", "Monthly");
  expect(new Date(month.end).getFullYear()).toBe(2027);
  expect(new Date(month.end).getMonth()).toBe(0);
});
it("counts elapsed time through spring and fall clock changes", () => {
  for (const [start, end, hours] of [
    ["2026-03-08T00:00:00-05:00", "2026-03-09T00:00:00-04:00", 23],
    ["2026-11-01T00:00:00-04:00", "2026-11-02T00:00:00-05:00", 25],
  ]) {
    expect(duration([{ start, end }], 0)).toBe(hours * 3600000);
  }
});
