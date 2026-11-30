/**
 * Groups of three (type id "connections", 4.5): the checker. Nine tiles; pick three that belong together and
 * check them. A right group opens with its verse; when two are found, the last three are the third group. Up to
 * three mistakes: the third ends the puzzle with the answer shown. Fewer mistakes is the reward, shown as marks,
 * never as a score.
 */
import { seededShuffle } from "../study/activities/shuffle";
import { CONNECTIONS_SHAPE, type ConnectionsPuzzle } from "./schema";
import type { PuzzleOutcome } from "./who-am-i";

export const MAX_MISTAKES = 3;

/** One letter per check, stored with the result: a group found ("g") or a miss ("m"). */
export type TryMark = "g" | "m";

export interface ConnectionsState {
  /** Groups found, in the order they were found (the last one may be found by elimination). */
  found: string[];
  /** Each check, in order: "gmg". The group found by elimination isn't a check. */
  tries: string;
  /** Wrong sets tried, as sorted tile ids joined by "+", so the same three aren't counted twice. */
  missed: string[];
  outcome?: PuzzleOutcome;
}

export const startConnections = (): ConnectionsState => ({ found: [], tries: "", missed: [] });

export const mistakes = (state: Pick<ConnectionsState, "tries">) => [...state.tries].filter((mark) => mark === "m").length;

/** The tiles in the order they're shown: shuffled the same way for everyone, by the puzzle's id. */
export const tileOrder = (puzzle: ConnectionsPuzzle) => seededShuffle(puzzle.content.tiles, `${puzzle.id}:tiles`);

export const groupById = (puzzle: ConnectionsPuzzle, id: string) => puzzle.answer.groups.find((group) => group.id === id);

/** Tiles not yet in a found group, in the order they're shown. */
export function tilesLeft(puzzle: ConnectionsPuzzle, state: ConnectionsState) {
  const done = new Set(state.found.flatMap((id) => groupById(puzzle, id)?.tileIds ?? []));
  return tileOrder(puzzle).filter((tile) => !done.has(tile.id));
}

const setKey = (tileIds: readonly string[]) => [...tileIds].sort().join("+");

export type CheckResult =
  | {
      ok: true;
      state: ConnectionsState;
      /** The group just found, if the three were one. */
      group?: string;
      /** The group found by elimination, after the second. */
      last?: string;
      /** A miss with two of the three in one group. */
      near: boolean;
    }
  | { ok: false; reason: "size" | "repeated" | "over" };

/** Checks three tiles. */
export function checkGroup(puzzle: ConnectionsPuzzle, state: ConnectionsState, tileIds: readonly string[]): CheckResult {
  if (state.outcome) return { ok: false, reason: "over" };
  const left = new Set(tilesLeft(puzzle, state).map((tile) => tile.id));
  const picked = [...new Set(tileIds)];
  if (picked.length !== CONNECTIONS_SHAPE.size || picked.some((id) => !left.has(id))) return { ok: false, reason: "size" };
  const key = setKey(picked);
  if (state.missed.includes(key)) return { ok: false, reason: "repeated" };

  const open = puzzle.answer.groups.filter((group) => !state.found.includes(group.id));
  const match = open.find((group) => setKey(group.tileIds) === key);
  if (match) {
    const found = [...state.found, match.id];
    const rest = open.filter((group) => group.id !== match.id);
    // With one group left, its three tiles are all that's left: it's found too.
    const last = rest.length === 1 ? rest[0].id : undefined;
    const next: ConnectionsState = { ...state, found: last ? [...found, last] : found, tries: `${state.tries}g` };
    if (next.found.length === puzzle.answer.groups.length) next.outcome = "solved";
    return { ok: true, state: next, group: match.id, last, near: false };
  }
  const near = open.some((group) => group.tileIds.filter((id) => picked.includes(id)).length === CONNECTIONS_SHAPE.size - 1);
  const next: ConnectionsState = { ...state, tries: `${state.tries}m`, missed: [...state.missed, key] };
  if (mistakes(next) >= MAX_MISTAKES) return { ok: true, state: revealConnections(puzzle, next), near };
  return { ok: true, state: next, near };
}

/** "Show me the answer" (or the last mistake): every group opens, the ones found first. */
export function revealConnections(puzzle: ConnectionsPuzzle, state: ConnectionsState): ConnectionsState {
  const rest = puzzle.answer.groups.map((group) => group.id).filter((id) => !state.found.includes(id));
  return { ...state, found: [...state.found, ...rest], outcome: state.outcome ?? "revealed" };
}

/** Groups the learner found themselves (a revealed puzzle's other groups were shown, not found). */
export const groupsFound = (state: ConnectionsState) =>
  state.outcome === "revealed" ? [...state.tries].filter((mark) => mark === "g").length : state.found.length;
