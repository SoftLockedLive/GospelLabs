/**
 * The Advent calendar (4.5): 25 doors, December 1 to 25, each one that date's daily puzzle. Which puzzle a door
 * holds is read from the puzzle list by date, never written here, so the calendar follows whatever the daily
 * content says. Pure functions of a date key, like the rest of the daily puzzle.
 *
 * A door is locked until its date, today's on its date, and open after it: played (finished on the day, so there
 * is a stored result) or not yet (playable as practice, like any past puzzle). A door whose date has no puzzle
 * stays shut.
 */
import { daysBetween, type DateKey } from "./date";
import { puzzleForDate } from "./rotation";
import type { DailyType } from "./schema";

export const ADVENT_DAYS = 25;

export type DoorState = "locked" | "today" | "open" | "played" | "empty";

export interface AdventDoor<P> {
  /** 1–25. */
  day: number;
  date: DateKey;
  state: DoorState;
  /** True on the door's own date (its state is then "today", or "played" once it's done). */
  isToday: boolean;
  /** That date's puzzle, once the door can be opened. */
  puzzle?: P;
}

type DatedPuzzle = { date: DateKey; type: DailyType };

/**
 * Which year's calendar to show on `today`: this year's from November on (so it's there, all locked, in the
 * run-up), last year's before that (every door open, for practice).
 */
export function adventYear(today: DateKey): number {
  const [year, month] = today.split("-").map(Number);
  return month >= 11 ? year : year - 1;
}

/** December `day` of `year`. */
export const adventDate = (year: number, day: number): DateKey => `${year}-12-${String(day).padStart(2, "0")}`;

/** The 25 doors on `today`, in date order. `played` holds the dates with a stored result. */
export function adventDoors<P extends DatedPuzzle>(puzzles: readonly P[], played: ReadonlySet<DateKey>, today: DateKey): AdventDoor<P>[] {
  const year = adventYear(today);
  return Array.from({ length: ADVENT_DAYS }, (_, index) => {
    const day = index + 1;
    const date = adventDate(year, day);
    const ahead = daysBetween(today, date);
    const isToday = ahead === 0;
    if (ahead > 0) return { day, date, state: "locked", isToday };
    const puzzle = puzzleForDate(puzzles, date);
    if (!puzzle) return { day, date, state: "empty", isToday };
    const state: DoorState = played.has(date) ? "played" : isToday ? "today" : "open";
    return { day, date, state, isToday, puzzle };
  });
}

/**
 * Where the calendar stands on `today`: before December 1 (`daysToGo` until door 1), during Advent (today's
 * door), or after the 25th.
 */
export type AdventProgress = { phase: "before"; daysToGo: number } | { phase: "during"; day: number } | { phase: "after" };

export function adventProgress(today: DateKey): AdventProgress {
  const first = adventDate(adventYear(today), 1);
  const day = daysBetween(first, today) + 1;
  if (day < 1) return { phase: "before", daysToGo: 1 - day };
  if (day <= ADVENT_DAYS) return { phase: "during", day };
  return { phase: "after" };
}

/**
 * The order the doors are hung in, like a real calendar: scattered, never in a row. Door 25 is the big one and
 * is placed by the page (in the middle), so it isn't listed.
 */
export const DOOR_ORDER: readonly number[] = [7, 19, 3, 14, 22, 11, 1, 16, 9, 24, 5, 18, 12, 2, 21, 8, 15, 23, 4, 10, 17, 6, 20, 13];
