/**
 * A half-played puzzle (4.6): where a daily, practice, or pack puzzle stood after the last move, so a reload
 * or a closed tab carries on from there. One draft per daily date (`daily:2026-11-30`, practice of a past
 * date included) and one per pack puzzle (`pack:<pack>:<puzzle>`), stored in IndexedDB (`puzzleDrafts`).
 *
 * Drafts are device state, not history: never in a backup (export leaves them out, import never writes
 * them), deleted when the puzzle ends (a daily result and its draft in one transaction), and a draft that no
 * longer fits its puzzle (the content changed, or the record is damaged) is simply ignored. A draft never
 * writes a daily result by itself: finishing is what does that, and only on the puzzle's own date.
 */
import { z } from "zod";
import { STUDY_DATA_VERSION } from "../study/user-data";
import { MAX_MISTAKES, type ConnectionsState } from "./connections";
import type { DateKey } from "./date";
import { dateKeySchema, type DailyType, type Puzzle } from "./schema";
import type { EscapeState } from "./escape-room";
import type { DetectiveState } from "./verse-detective";
import { MAX_GUESSES, type WordleState } from "./verse-wordle";
import type { WhoAmIState } from "./who-am-i";

export const DRAFT_DATA_VERSION = STUDY_DATA_VERSION;

/** Drafts not touched for this long are cleared when another is saved: nobody resumes a puzzle after two months. */
export const DRAFT_KEEP_DAYS = 60;

export const dailyDraftId = (date: DateKey) => `daily:${date}`;
export const packDraftId = (packId: string, puzzleId: string) => `pack:${packId}:${puzzleId}`;

const ids = z.array(z.string().min(1)).max(50);
const whoAmIStateSchema = z.object({ examined: ids.min(1), answer: ids });
const wordleStateSchema = z.object({ guesses: z.array(z.string().regex(/^[a-z]{5}$/)).max(MAX_GUESSES) });
const detectiveStateSchema = z.object({ tapped: ids });
const connectionsStateSchema = z.object({ found: ids, tries: z.string().regex(/^[gm]{0,8}$/), missed: z.array(z.string().min(1)).max(8) });

const escapeStateSchema = z.object({ opened: ids, hints: ids });

/** Where a game stood: the state its checker works on, never finished. */
export type PuzzleProgress = WhoAmIState | WordleState | DetectiveState | ConnectionsState | EscapeState;

export const puzzleDraftSchema = z
  .object({
    id: z.string().min(1),
    dataVersion: z.number().int().positive().optional(),
    kind: z.enum(["daily", "pack"]),
    /** Daily drafts: the puzzle's date. */
    date: dateKeySchema.optional(),
    puzzleId: z.string().min(1),
    type: z.string().min(1),
    /** When the puzzle was first opened (a daily result keeps it), and the last move. */
    startedAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    /** The game's state, checked against the puzzle when it is resumed (restoreProgress). */
    state: z.record(z.string(), z.unknown()),
  })
  .loose();
export type PuzzleDraft = z.infer<typeof puzzleDraftSchema>;

interface DraftInput {
  id: string;
  kind: PuzzleDraft["kind"];
  date?: DateKey;
  puzzle: Pick<Puzzle, "id" | "type">;
  startedAt: Date;
  now: Date;
  state: PuzzleProgress;
}

export function puzzleDraft({ id, kind, date, puzzle, startedAt, now, state }: DraftInput): PuzzleDraft {
  return {
    id,
    dataVersion: DRAFT_DATA_VERSION,
    kind,
    ...(date ? { date } : {}),
    puzzleId: puzzle.id,
    type: puzzle.type,
    startedAt: startedAt.toISOString(),
    updatedAt: now.toISOString(),
    state: { ...state } as Record<string, unknown>,
  };
}

const unique = (values: readonly string[]) => new Set(values).size === values.length;
const within = (values: readonly string[], allowed: Iterable<string>) => {
  const set = new Set(allowed);
  return values.every((value) => set.has(value));
};

/**
 * The game state to carry on from, when `draft` is a valid, unfinished game of this very puzzle; otherwise
 * undefined, and the puzzle starts fresh. Every id must still be in the puzzle and nothing may already be
 * solved, so a draft from older content can never show a wrong state or end a puzzle by itself.
 */
export function restoreProgress(puzzle: Puzzle, draft: unknown): PuzzleProgress | undefined {
  const parsed = puzzleDraftSchema.safeParse(draft);
  if (!parsed.success) return undefined;
  const { puzzleId, type, state, dataVersion } = parsed.data;
  if (puzzleId !== puzzle.id || type !== puzzle.type || (dataVersion ?? 1) > DRAFT_DATA_VERSION) return undefined;
  switch (puzzle.type) {
    case "who-am-i": {
      const result = whoAmIStateSchema.safeParse(state);
      if (!result.success) return undefined;
      const { examined, answer } = result.data;
      const clues = puzzle.content.clues.map((clue) => clue.id);
      const ok =
        unique(examined) &&
        unique(answer) &&
        examined[0] === clues[0] &&
        within(examined, clues) &&
        within(answer, puzzle.content.options.map((option) => option.id)) &&
        !answer.includes(puzzle.answer.optionId);
      return ok ? { examined, answer } : undefined;
    }
    case "verse-wordle": {
      const result = wordleStateSchema.safeParse(state);
      if (!result.success) return undefined;
      const { guesses } = result.data;
      const ok = guesses.length > 0 && guesses.length < MAX_GUESSES && unique(guesses) && !guesses.includes(puzzle.answer.word);
      return ok ? { guesses } : undefined;
    }
    case "verse-detective": {
      const result = detectiveStateSchema.safeParse(state);
      if (!result.success) return undefined;
      const { tapped } = result.data;
      const phrases = puzzle.content.phrases.map((phrase) => phrase.id);
      const ok = tapped.length > 0 && unique(tapped) && within(tapped, phrases) && !tapped.includes(puzzle.answer.phraseId);
      return ok ? { tapped } : undefined;
    }
    case "connections": {
      const result = connectionsStateSchema.safeParse(state);
      if (!result.success) return undefined;
      const { found, tries, missed } = result.data;
      const groups = puzzle.answer.groups.map((group) => group.id);
      const tiles = new Set(puzzle.content.tiles.map((tile) => tile.id));
      const marks = [...tries];
      const ok =
        tries.length > 0 &&
        unique(found) &&
        within(found, groups) &&
        // Two found means the third is found too, and the puzzle is over.
        found.length < groups.length - 1 &&
        marks.filter((mark) => mark === "g").length === found.length &&
        marks.filter((mark) => mark === "m").length === missed.length &&
        missed.length < MAX_MISTAKES &&
        unique(missed) &&
        missed.every((key) => key.split("+").every((id) => tiles.has(id)));
      return ok ? { found, tries, missed } : undefined;
    }
    case "escape-room": {
      const result = escapeStateSchema.safeParse(state);
      if (!result.success) return undefined;
      const { opened, hints } = result.data;
      const locks = puzzle.content.locks.map((lock) => lock.id);
      const ok = opened.length + hints.length > 0 && unique(opened) && within(opened, locks) && within(hints, locks) && opened.length < locks.length;
      return ok ? { opened, hints } : undefined;
    }
  }
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * How far a draft got, in a few words for Home's "Continue · …": "clue 2", "2 guesses", "1 tap",
 * "1 group found". Only from the draft's shape (Home has no answers); null when it isn't a draft of `puzzle`.
 */
export function draftProgressWords(draft: unknown, puzzle: { id: string; type: DailyType }): string | null {
  const parsed = puzzleDraftSchema.safeParse(draft);
  if (!parsed.success || parsed.data.puzzleId !== puzzle.id || parsed.data.type !== puzzle.type) return null;
  const { state } = parsed.data;
  switch (puzzle.type) {
    case "who-am-i": {
      const result = whoAmIStateSchema.safeParse(state);
      return result.success ? `clue ${result.data.examined.length}` : null;
    }
    case "verse-wordle": {
      const result = wordleStateSchema.safeParse(state);
      return result.success && result.data.guesses.length > 0 ? plural(result.data.guesses.length, "guess", "guesses") : null;
    }
    case "verse-detective": {
      const result = detectiveStateSchema.safeParse(state);
      return result.success && result.data.tapped.length > 0 ? plural(result.data.tapped.length, "tap", "taps") : null;
    }
    case "connections": {
      const result = connectionsStateSchema.safeParse(state);
      if (!result.success || result.data.tries.length === 0) return null;
      const { found, missed } = result.data;
      return found.length > 0 ? `${plural(found.length, "group", "groups")} found` : plural(missed.length, "mistake", "mistakes");
    }
    case "escape-room": {
      const result = escapeStateSchema.safeParse(state);
      return result.success && result.data.opened.length > 0 ? `${plural(result.data.opened.length, "lock", "locks")} open` : null;
    }
  }
}
