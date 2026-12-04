/**
 * The streak, milestones, and personal bests, all worked out from the stored
 * history (one result per date) each time they're shown. Nothing here is
 * stored, so nothing can drift, and a merged history gives the right streak.
 *
 * A missed day is never shown as a failure: the streak just starts again,
 * and the words for that are gentle (see the components).
 *
 * Only a day that had a puzzle can be missed. A day with nothing scheduled
 * (a gap in the calendar, or every day after the last written puzzle) is
 * skipped: it neither adds to the streak nor uses a grace day.
 */
import { addDays, daysBetween, type DateKey } from "./date";
import type { DailyResult } from "./results";

/**
 * Grace days: one missed day per `perDays` days doesn't end the streak, so
 * two missed days must be at least `perDays` apart (missing every Sunday is
 * fine). The owner's rule, in one place: one grace day per 7 days. (Grace days keep the streak going; they
 * don't add to it.)
 */
export const GRACE_RULE = { perDays: 7 } as const;

/** Whether a date had a puzzle in the content. A day without one can't be missed. */
export type PuzzleDays = (date: DateKey) => boolean;

/** PuzzleDays for a list of dated puzzles. */
export function puzzleDays(puzzles: Iterable<{ date: DateKey }>): PuzzleDays {
  const scheduled = new Set<DateKey>();
  for (const puzzle of puzzles) scheduled.add(puzzle.date);
  return (date) => scheduled.has(date);
}

/** Streak lengths, in days played, that get a quiet note on the result screen. */
export const STREAK_MILESTONES = [7, 14, 30] as const;
/** Puzzles finished in all, likewise. */
export const PUZZLE_MILESTONES = [100] as const;

export interface Streak {
  /** Days played in the current streak (0 when there isn't one). */
  days: number;
  /** Missed days the grace rule covered inside it. */
  graceDays: number;
  /** True when today's puzzle is finished. */
  playedToday: boolean;
}

/**
 * The current streak on `today`. Today not being played yet doesn't end it
 * (there's still time); a missed day is covered by grace if the next missed
 * day is at least `GRACE_RULE.perDays` days after it, counting back from today.
 * A day for which `hasPuzzle` is false is passed over: it is never a miss.
 */
export function currentStreak(dates: Iterable<DateKey>, today: DateKey, hasPuzzle: PuzzleDays): Streak {
  const played = new Set(dates);
  const playedToday = played.has(today);
  const earliest = [...played].reduce<DateKey | null>((min, date) => (min === null || daysBetween(date, min) > 0 ? date : min), null);
  if (earliest === null || daysBetween(earliest, today) < 0) return { days: 0, graceDays: 0, playedToday };

  let days = 0;
  let graceDays = 0;
  // The newest missed day so far, and the streak as it stood just after it (counting back from today).
  let lastMiss: { day: DateKey; days: number; graceDays: number } | null = null;
  for (let day = playedToday ? today : addDays(today, -1); daysBetween(earliest, day) >= 0; day = addDays(day, -1)) {
    if (played.has(day)) {
      days++;
      continue;
    }
    // Nothing to play that day (a calendar gap, or after the last written puzzle): not a miss.
    if (!hasPuzzle(day)) continue;
    // Two missed days within the window: the newer one isn't covered, so the streak is what came after it.
    if (lastMiss !== null && daysBetween(day, lastMiss.day) < GRACE_RULE.perDays) return { days: lastMiss.days, graceDays: lastMiss.graceDays, playedToday };
    lastMiss = { day, days, graceDays };
    graceDays++;
  }
  // The walk ends on the earliest day played, so every missed day counted had a played day before it.
  return { days, graceDays, playedToday };
}

export const dates = (results: readonly Pick<DailyResult, "date">[]) => results.map((result) => result.date);

export type Milestone = { kind: "days"; days: number } | { kind: "puzzles"; count: number };

/**
 * The milestone reached by finishing today's puzzle, if any: a streak of
 * exactly 7, 14, or 30 days, or the 100th puzzle. Only on the day it's reached.
 */
export function milestoneToday(results: readonly Pick<DailyResult, "date">[], today: DateKey, hasPuzzle: PuzzleDays): Milestone | null {
  const played = dates(results);
  if (!played.includes(today)) return null;
  if ((PUZZLE_MILESTONES as readonly number[]).includes(results.length)) return { kind: "puzzles", count: results.length };
  const { days } = currentStreak(played, today, hasPuzzle);
  if ((STREAK_MILESTONES as readonly number[]).includes(days)) return { kind: "days", days };
  return null;
}

export interface PersonalBests {
  /** Fewest clues needed to solve a Who am I?, out of that puzzle's clues. */
  whoAmI?: { cluesUsed: number; clueCount: number; date: DateKey };
  /** Fewest guesses needed to find a missing word. */
  wordle?: { guesses: number; date: DateKey };
  /** Fewest taps needed to find a Verse detective phrase, out of that puzzle's phrases. */
  detective?: { tapsUsed: number; phraseCount: number; date: DateKey };
  /** Fewest mistakes in a solved Groups of three. */
  groups?: { mistakes: number; date: DateKey };
  /** Fewest hints in an Escape room got out of. */
  escape?: { hintsUsed: number; date: DateKey };
}

/** Personal bests per type, from solved puzzles only. Shown only inside history. */
export function personalBests(results: readonly DailyResult[]): PersonalBests {
  const bests: PersonalBests = {};
  for (const result of results) {
    if (result.outcome !== "solved") continue;
    if (result.type === "who-am-i" && result.cluesUsed && result.clueCount) {
      if (!bests.whoAmI || result.cluesUsed < bests.whoAmI.cluesUsed) {
        bests.whoAmI = { cluesUsed: result.cluesUsed, clueCount: result.clueCount, date: result.date };
      }
    }
    if (result.type === "verse-wordle" && result.guesses?.length) {
      if (!bests.wordle || result.guesses.length < bests.wordle.guesses) bests.wordle = { guesses: result.guesses.length, date: result.date };
    }
    // Fewest raw taps wins, whatever each puzzle's number of phrases (1 of 6 and 1 of 3 tie): intended, it's a personal note, not a score.
    if (result.type === "verse-detective" && result.tapsUsed && result.phraseCount) {
      if (!bests.detective || result.tapsUsed < bests.detective.tapsUsed) {
        bests.detective = { tapsUsed: result.tapsUsed, phraseCount: result.phraseCount, date: result.date };
      }
    }
    if (result.type === "connections" && result.mistakes !== undefined) {
      if (!bests.groups || result.mistakes < bests.groups.mistakes) bests.groups = { mistakes: result.mistakes, date: result.date };
    }
    if (result.type === "escape-room" && result.hintsUsed !== undefined) {
      if (!bests.escape || result.hintsUsed < bests.escape.hintsUsed) bests.escape = { hintsUsed: result.hintsUsed, date: result.date };
    }
  }
  return bests;
}
