import { DateTime } from "luxon";
export function total(snapshot, now) {
  const start = Date.parse(snapshot.range.start),
    end = Date.parse(snapshot.range.end);
  return snapshot.rows.reduce((sum, row) => sum + duration(row.intervals, now, start, end), 0);
}
export function duration(intervals, now, start = -Infinity, end = Infinity) {
  return intervals.reduce(
    (total, i) =>
      total +
      Math.max(
        0,
        Math.min(i.end ? Date.parse(i.end) : now, end) - Math.max(Date.parse(i.start), start),
      ),
    0,
  );
}
export function localDate(date, zone) {
  if (zone) return DateTime.fromJSDate(date, { zone }).toISODate();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function bounds(day, mode, zone) {
  if (zone) {
    const unit = { Daily: "day", Weekly: "week", Monthly: "month" }[mode];
    const first = DateTime.fromISO(day, { zone }).startOf(unit);
    return {
      start: first.toUTC().toISO(),
      end: first
        .plus({ [unit]: 1 })
        .toUTC()
        .toISO(),
    };
  }
  const start = new Date(day + "T00:00:00");
  if (mode === "Weekly") start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  if (mode === "Monthly") start.setDate(1);
  const end = new Date(start);
  if (mode === "Monthly") end.setMonth(end.getMonth() + 1);
  else end.setDate(end.getDate() + (mode === "Weekly" ? 7 : 1));
  return { start: start.toISOString(), end: end.toISOString() };
}
export function elapsed(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
