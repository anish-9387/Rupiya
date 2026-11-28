/** Timestamps are stored in UTC and always shown in India Standard Time. */
const TIME_ZONE = "Asia/Kolkata";
const DAY_MS = 86_400_000;

const isoDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dayAndTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
const fullDay = new Intl.DateTimeFormat("en-IN", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** The IST calendar day (YYYY-MM-DD) that an instant falls on. */
export function day(date: Date | string = new Date()) {
  return isoDay.format(new Date(date));
}

/** IST has no daylight saving, so whole days can be subtracted directly. */
export function daysAgo(days: number, from: Date = new Date()) {
  return day(new Date(from.getTime() - days * DAY_MS));
}

/** "27 Nov, 8:15 pm" in IST. */
export const when = (date: Date | string) => dayAndTime.format(new Date(date));

/** "27 Nov 2026" in IST. Accepts an instant or a YYYY-MM-DD day. */
export const longDay = (date: Date | string = new Date()) =>
  fullDay.format(
    new Date(
      typeof date === "string" && date.length === 10
        ? date + "T12:00:00+05:30"
        : date,
    ),
  );
