/**
 * Daily puzzle history: one record per date the learner finished that
 * date's puzzle on the day, stored in IndexedDB (`dailyResults`) and
 * included in backups. Records are never changed after they're saved: the
 * first completion of a date wins, on this device and when backups merge.
 *
 * Only history is stored. The streak, totals, milestones, and personal bests
 * are worked out from these records whenever they're shown (streak.ts), so
 * there's no counter to drift, and two devices' histories merge by date.
 * Practice (a past puzzle played from history) is never stored.
 */
import { z } from "zod";
import { STUDY_DATA_VERSION } from "../study/user-data";
import type { DateKey } from "./date";
import { groupsFound, mistakes, type ConnectionsState } from "./connections";
import { dateKeySchema, DAILY_TYPES, type DailyType, type EscapeRoomPuzzle, type Puzzle, type VerseDetectivePuzzle, type WhoAmIPuzzle } from "./schema";
import { lockMarks, type EscapeState } from "./escape-room";
import { tapsUsed, type DetectiveState } from "./verse-detective";
import { encodeMarks, markGuess, type WordleState } from "./verse-wordle";
import type { PuzzleOutcome, WhoAmIState } from "./who-am-i";

export const DAILY_DATA_VERSION = STUDY_DATA_VERSION;

const timestampSchema = z.iso.datetime();

export const dailyResultSchema = z
  .object({
    /** The puzzle's date: one record per date. */
    id: dateKeySchema,
    dataVersion: z.number().int().positive().optional(),
    date: dateKeySchema,
    puzzleId: z.string().min(1),
    /** A string, not an enum, so a type added by a newer version is still kept and counted. */
    type: z.string().min(1),
    /** When the puzzle was opened (on its date) and when it was finished. */
    startedAt: timestampSchema,
    completedAt: timestampSchema,
    /** The same as completedAt: a result is never edited. Backups compare it. */
    updatedAt: timestampSchema,
    /** Found it, or chose to see the answer (or used every guess). */
    outcome: z.enum(["solved", "revealed"]),
    /** Who am I?: clues open when it was solved, out of how many. */
    cluesUsed: z.number().int().positive().optional(),
    clueCount: z.number().int().positive().optional(),
    /** Missing word: the guesses in order, and each one's marks ("cpaaa"), kept so history shows what was seen. */
    guesses: z.array(z.string().regex(/^[a-z]{5}$/)).max(6).optional(),
    marks: z.array(z.string().regex(/^[cpa]{5}$/)).max(6).optional(),
    /** Verse detective (4.5): phrases tapped, out of how many were marked. */
    tapsUsed: z.number().int().min(0).optional(),
    phraseCount: z.number().int().positive().optional(),
    /** Groups of three (4.5): each check in order, "g" a group found and "m" a miss ("mgg"), and the misses. */
    tries: z.string().regex(/^[gm]{0,8}$/).optional(),
    mistakes: z.number().int().min(0).optional(),
    /** Groups of three: the groups the learner found (ids), so a revealed puzzle can tell found from shown. */
    found: z.array(z.string().min(1)).max(3).optional(),
    /** Escape room (4.10): how each lock went ("n" no hint, "h" a hint, "s" shown), and how many hints in all. */
    locks: z.string().regex(/^[nhs]{1,5}$/).optional(),
    hintsUsed: z.number().int().min(0).optional(),
  })
  .loose()
  .refine((result) => result.id === result.date, { error: "A daily result's id is its date" });
export type DailyResult = z.infer<typeof dailyResultSchema>;

export const isKnownType = (type: string): type is DailyType => (DAILY_TYPES as readonly string[]).includes(type);

interface ResultInput {
  puzzle: Puzzle;
  /** The date the puzzle was opened on (fixed when it opened, so midnight never changes it). */
  date: DateKey;
  startedAt: Date;
  completedAt: Date;
}

/** What a result screen shows of how a puzzle went: a stored result's details, or a practice or pack round's. */
export type ResultDetail = Pick<DailyResult, "outcome" | "cluesUsed" | "clueCount" | "guesses" | "marks" | "tapsUsed" | "phraseCount" | "tries" | "mistakes" | "found" | "locks" | "hintsUsed">;

/** How each game went, as a ResultDetail. `state` is the state when it was solved, or just before the answer was shown. */
export const whoAmIDetail = (puzzle: WhoAmIPuzzle, state: WhoAmIState, outcome: PuzzleOutcome): ResultDetail => ({
  outcome,
  cluesUsed: Math.max(1, state.examined.length),
  clueCount: puzzle.content.clues.length,
});

export const wordleDetail = (answer: string, state: WordleState, outcome: PuzzleOutcome): ResultDetail => ({
  outcome,
  guesses: [...state.guesses],
  marks: state.guesses.map((guess) => encodeMarks(markGuess(guess, answer))),
});

export const detectiveDetail = (puzzle: VerseDetectivePuzzle, state: DetectiveState, outcome: PuzzleOutcome): ResultDetail => ({
  outcome,
  tapsUsed: tapsUsed(state),
  phraseCount: puzzle.content.phrases.length,
});

export const connectionsDetail = (state: ConnectionsState, outcome: PuzzleOutcome): ResultDetail => ({
  outcome,
  tries: state.tries,
  mistakes: mistakes(state),
  found: state.found.slice(0, groupsFound(state)),
});

export const escapeDetail = (puzzle: EscapeRoomPuzzle, state: EscapeState, outcome: PuzzleOutcome): ResultDetail => ({
  outcome,
  locks: lockMarks(puzzle, state),
  hintsUsed: state.hints.length,
});

/** The record for any finished puzzle, from what its game reported (see puzzle-game.tsx). Undefined details are left out. */
export function puzzleResult({ puzzle, date, startedAt, completedAt }: ResultInput, detail: ResultDetail): DailyResult {
  const at = completedAt.toISOString();
  const details = Object.fromEntries(Object.entries(detail).filter(([, value]) => value !== undefined)) as ResultDetail;
  return {
    id: date,
    date,
    puzzleId: puzzle.id,
    type: puzzle.type,
    startedAt: startedAt.toISOString(),
    completedAt: at,
    updatedAt: at,
    ...details,
  };
}

/**
 * Two copies of the same date's result: the one finished first wins
 * (ties keep `stored`). Results are history, not edits.
 */
export const firstCompletion = <T extends Pick<DailyResult, "completedAt">>(stored: T, incoming: T): T =>
  Date.parse(incoming.completedAt) < Date.parse(stored.completedAt) ? incoming : stored;
