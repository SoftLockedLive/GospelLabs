/**
 * Calendar dates for the daily puzzle, as "YYYY-MM-DD" strings on the
 * player's own calendar (like Wordle: everyone gets the same puzzle on the
 * same local date, and it changes at local midnight).
 *
 * A date is only ever read from the clock once, by `localDateKey`, through
 * Intl in the player's time zone. Everything after that is calendar
 * arithmetic on the string (done on UTC dates, which have no daylight-saving
 * changes), never milliseconds-per-day arithmetic on local times: a 23- or
 * 25-hour day can't skip or repeat a puzzle.
 */

/** A calendar date, "2026-11-30". */
export type DateKey = string;

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(key: DateKey): [number, number, number] | null {
  const match = DATE_KEY.exec(key);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return [year, month, day];
}

/** True for a real calendar date written "YYYY-MM-DD" (so "2026-02-30" is not one). */
export const isDateKey = (value: unknown): value is DateKey => typeof value === "string" && parts(value) !== null;

function utc(key: DateKey): Date {
  const parsed = parts(key);
  if (!parsed) throw new RangeError(`Not a date: "${key}"`);
  return new Date(Date.UTC(parsed[0], parsed[1] - 1, parsed[2]));
}

const pad = (n: number) => String(n).padStart(2, "0");
const keyOfUtc = (date: Date): DateKey => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

/**
 * The calendar date of `instant` in `timeZone` (the device's own zone when
 * left out). Throws for an unknown time zone, like Intl.
 */
export function localDateKey(instant: Date, timeZone?: string): DateKey {
  const formatted = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => formatted.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** The date `days` after `key` (before it, when negative). */
export function addDays(key: DateKey, days: number): DateKey {
  const date = utc(key);
  date.setUTCDate(date.getUTCDate() + days);
  return keyOfUtc(date);
}

/** Whole calendar days from `from` to `to`: 1 for consecutive dates, negative when `to` is earlier. */
export const daysBetween = (from: DateKey, to: DateKey): number => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);

export const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const weekdayOf = (key: DateKey): Weekday => WEEKDAYS[utc(key).getUTCDay()];

const longFormat = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
const shortFormat = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

/** "Monday, November 30" */
export const formatLongDateKey = (key: DateKey) => longFormat.format(utc(key));

/** "Nov 30" */
export const formatShortDateKey = (key: DateKey) => shortFormat.format(utc(key));
