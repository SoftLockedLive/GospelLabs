/**
 * Which puzzle is today's. The schedule says which type each date gets
 * (weekday rotation, then per-date overrides); the puzzle list holds one
 * puzzle per date. Pure functions of a date key, so the same date gives the
 * same puzzle on every device.
 */
import { addDays, daysBetween, isDateKey, weekdayOf, type DateKey } from "./date";
import type { DailySchedule, DailyType } from "./schema";

/** The type scheduled for a date. */
export function scheduledType(schedule: Pick<DailySchedule, "weekdays" | "overrides">, date: DateKey): DailyType {
  return schedule.overrides[date] ?? schedule.weekdays[weekdayOf(date)];
}

/** The puzzle number shown on a result and its share text: 1 on the start date. Null before it. */
export function puzzleNumber(schedule: Pick<DailySchedule, "startDate">, date: DateKey): number | null {
  const days = daysBetween(schedule.startDate, date);
  return days >= 0 ? days + 1 : null;
}

/** The puzzle written for a date, if any. */
export function puzzleForDate<T extends { date: DateKey }>(puzzles: readonly T[], date: DateKey): T | undefined {
  return puzzles.find((puzzle) => puzzle.date === date);
}

/**
 * Which date the daily page is for, from its link (?date=, or ?puzzle= by id): any date up to `today`
 * (a past one is practice), else today. A date after `today` is never opened: it comes back as `later`, so
 * the page can say when it opens. A shared result links its own date, and a sender in a time zone ahead
 * can be a day past the reader: that puzzle's answer isn't out on the reader's calendar yet.
 */
export function requestedDate(
  puzzles: readonly { id: string; date: DateKey }[],
  today: DateKey,
  asked: { date?: string | null; puzzle?: string | null },
): { date: DateKey; later?: DateKey } {
  const date = asked.date ?? puzzles.find((puzzle) => puzzle.id === asked.puzzle)?.date ?? null;
  if (!date || !isDateKey(date)) return { date: today };
  return daysBetween(date, today) >= 0 ? { date } : { date: today, later: date };
}

/** Puzzles from before `today`, newest first: the practice archive. Future puzzles are never listed. */
export function pastPuzzles<T extends { date: DateKey }>(puzzles: readonly T[], today: DateKey): T[] {
  return puzzles.filter((puzzle) => daysBetween(puzzle.date, today) > 0).sort((a, b) => daysBetween(a.date, b.date));
}

/** Dates from `from` on that have no puzzle, or one of the wrong type, within `days` days. */
export function scheduleGaps(
  schedule: Pick<DailySchedule, "weekdays" | "overrides">,
  puzzles: readonly { date: DateKey; type: DailyType }[],
  from: DateKey,
  days: number,
): { date: DateKey; expected: DailyType; found?: DailyType }[] {
  const gaps: { date: DateKey; expected: DailyType; found?: DailyType }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const expected = scheduledType(schedule, date);
    const puzzle = puzzleForDate(puzzles, date);
    if (!puzzle || puzzle.type !== expected) gaps.push({ date, expected, found: puzzle?.type });
  }
  return gaps;
}

/** How many days must be written ahead of today before a deploy (the runway test, src/lib/daily-runway.test.ts). */
export const RUNWAY_DAYS = 21;

/** Dated puzzle days after `today`: how far ahead the calendar is written. */
export function runwayDays(puzzles: readonly { date: DateKey }[], today: DateKey): number {
  return new Set(puzzles.filter((puzzle) => daysBetween(today, puzzle.date) > 0).map((puzzle) => puzzle.date)).size;
}
