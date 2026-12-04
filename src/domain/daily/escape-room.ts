/**
 * Escape room (4.10): a drawn room with things to look at and a few locks. Every lock opens with what's in the
 * room: a number code, a word, or things in order. Opening one can uncover more (an object's `after`), and a later
 * lock can need what an earlier one gave. Each lock has hints that say more each time; hints are never punished.
 */
import type { EscapeRoomPuzzle } from "./schema";
import type { PuzzleOutcome } from "./who-am-i";

export interface EscapeState {
  /** Locks opened, by id, in the order they were opened. */
  opened: string[];
  /** One entry per hint taken: the lock's id. */
  hints: string[];
  outcome?: PuzzleOutcome;
}

export type EscapeLock = EscapeRoomPuzzle["content"]["locks"][number];
export type EscapeObject = EscapeRoomPuzzle["content"]["objects"][number];

export const startEscape = (): EscapeState => ({ opened: [], hints: [] });

/** What can be seen now: everything not waiting behind a closed lock. */
export const visibleObjects = (puzzle: EscapeRoomPuzzle, state: Pick<EscapeState, "opened">): EscapeObject[] =>
  puzzle.content.objects.filter((object) => !object.after || state.opened.includes(object.after));

export const lockSequence = (puzzle: EscapeRoomPuzzle, lockId: string): string[] => puzzle.answer.locks.find((lock) => lock.id === lockId)?.sequence ?? [];

/** Tries a lock: digits, letters (any case), or item ids in order. A wrong try costs nothing. */
export function tryLock(puzzle: EscapeRoomPuzzle, state: EscapeState, lockId: string, tried: readonly string[]): { state: EscapeState; open: boolean } {
  const answer = lockSequence(puzzle, lockId);
  const reachable = visibleObjects(puzzle, state).some((object) => object.lockId === lockId);
  const open = !state.outcome && reachable && answer.length > 0 && answer.length === tried.length && answer.every((value, i) => value === tried[i].toLowerCase());
  if (!open || state.opened.includes(lockId)) return { state, open };
  const opened = [...state.opened, lockId];
  const done = puzzle.content.locks.every((lock) => opened.includes(lock.id));
  return { state: { ...state, opened, ...(done ? { outcome: "solved" as const } : {}) }, open };
}

export const hintsTaken = (state: Pick<EscapeState, "hints">, lockId: string) => state.hints.filter((id) => id === lockId).length;

/** The lock's next hint, if it has one left. */
export function takeHint(puzzle: EscapeRoomPuzzle, state: EscapeState, lockId: string): EscapeState {
  const lock = puzzle.content.locks.find((item) => item.id === lockId);
  if (!lock || state.outcome || hintsTaken(state, lockId) >= lock.hints.length) return state;
  return { ...state, hints: [...state.hints, lockId] };
}

export const revealEscape = (state: EscapeState): EscapeState => ({ ...state, outcome: state.outcome ?? "revealed" });

/** How each lock went, in the room's order: "n" opened without a hint, "h" with one, "s" shown. Stored and shared. */
export const lockMarks = (puzzle: EscapeRoomPuzzle, state: EscapeState): string =>
  puzzle.content.locks.map((lock) => (!state.opened.includes(lock.id) ? "s" : hintsTaken(state, lock.id) > 0 ? "h" : "n")).join("");
