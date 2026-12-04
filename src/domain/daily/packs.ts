/**
 * Puzzle packs (4.4): topic sets of puzzles to play any time from Study › Puzzles ("Miracles of Jesus",
 * "Christmas"). Each puzzle is a daily puzzle without a date, played with the same games and result screen.
 * Packs never touch the daily streak or history: what's kept is only which pack puzzles were solved (and, since 4.9,
 * which had their answer shown), in one Exploration per pack (kind "puzzle-pack"), which backups and sync include.
 *
 * A pack puzzle never reuses a daily puzzle's answer (checked against every daily puzzle, past and upcoming), so a
 * pack can never spoil a day's puzzle.
 */
import { z } from "zod";
import { reviewStatusSchema } from "../review-status";
import { CONTENT_STATUSES, contentIdSchema } from "../study/content-schema";
import { explorationId, type Exploration } from "../study/user-data";
import type { DailyCheckContext } from "./content-checks";
import { DAILY_TYPE_MINUTES, packPuzzleSchema, type DailyPuzzle, type DailyType, type Puzzle } from "./schema";
import { answerPhrase } from "./verse-detective";
import { answerOption } from "./who-am-i";
import { plainLetters } from "./words";

const text = (max: number) => z.string().trim().min(1, { error: "Must not be empty" }).max(max);

export const puzzlePackSchema = z.strictObject({
  id: contentIdSchema,
  status: z.enum(CONTENT_STATUSES),
  reviewStatus: reviewStatusSchema,
  /** "Miracles of Jesus" */
  title: text(40),
  /** One line under the title. */
  description: text(120),
  puzzles: z.array(packPuzzleSchema).min(3).max(12),
});
export type PuzzlePack = z.infer<typeof puzzlePackSchema>;

/**
 * Words that name a puzzle's answer, normalized: the option's id and text and its `names` (Who am I?), the word
 * (Missing word), the phrase (Verse detective), or each group's three tiles (Groups of three: the same three tiles
 * in a pack would spoil that group).
 */
export function answerKeys(puzzle: Puzzle): string[] {
  switch (puzzle.type) {
    case "verse-wordle":
      return [puzzle.answer.word];
    case "verse-detective":
      return [plainLetters(answerPhrase(puzzle)?.phrase ?? "")].filter(Boolean);
    case "connections": {
      const text = new Map(puzzle.content.tiles.map((tile) => [tile.id, plainLetters(tile.text)]));
      return puzzle.answer.groups.map((group) => `group:${group.tileIds.map((id) => text.get(id) ?? id).sort().join("+")}`);
    }
    // A room isn't spoiled by its name; its locks are its own.
    case "escape-room":
      return [`room:${puzzle.id}`];
    case "who-am-i": {
      const option = answerOption(puzzle);
      return [puzzle.answer.optionId, option?.text ?? "", ...puzzle.answer.names].map(plainLetters).filter(Boolean);
    }
  }
}

/**
 * The whole-folder checks for puzzle packs, shared by the build (src/lib/puzzle-packs.ts) and the content editor:
 * each file valid and named for its id, puzzle ids unique (across packs and daily puzzles), no answer shared with
 * a daily puzzle, related steps published, concepts known, and shared sources declared identically.
 */
export function checkPuzzlePacks(
  rawPacks: Record<string, unknown>,
  daily: readonly DailyPuzzle[],
  context: DailyCheckContext,
): { packs: PuzzlePack[]; issues: string[] } {
  const issues: string[] = [];
  const packs: PuzzlePack[] = [];
  for (const [name, raw] of Object.entries(rawPacks)) {
    const parsed = puzzlePackSchema.safeParse(raw);
    if (!parsed.success) {
      issues.push(...parsed.error.issues.slice(0, 8).map((issue) => `puzzle-packs/${name}.json ${issue.path.join(".")}: ${issue.message}`));
      continue;
    }
    if (parsed.data.id !== name) issues.push(`puzzle-packs/${name}.json: id "${parsed.data.id}" must match the file name`);
    packs.push(parsed.data);
  }

  const dailyIds = new Set(daily.map((puzzle) => puzzle.id));
  const dailyAnswers = new Map<string, string>();
  for (const puzzle of daily) for (const key of answerKeys(puzzle)) dailyAnswers.set(key, `${puzzle.id} (${puzzle.date})`);
  const seenIds = new Set<string>();
  const seenSources = new Map<string, string>();
  for (const pack of packs) {
    for (const puzzle of pack.puzzles) {
      const where = `puzzle-packs/${pack.id}.json ${puzzle.id}`;
      if (seenIds.has(puzzle.id)) issues.push(`${where}: another pack puzzle has this id`);
      if (dailyIds.has(puzzle.id)) issues.push(`${where}: a daily puzzle has this id`);
      seenIds.add(puzzle.id);
      for (const key of answerKeys(puzzle)) {
        const clash = dailyAnswers.get(key);
        if (clash) issues.push(`${where}: its answer is also the daily puzzle ${clash}'s answer`);
      }
      if (puzzle.related) {
        const known = puzzle.related.kind === "passage" ? context.passages : context.sessions;
        if (!known.has(puzzle.related.id)) issues.push(`${where}: related ${puzzle.related.kind} "${puzzle.related.id}" isn't published`);
      }
      for (const concept of puzzle.concepts) if (!context.concepts.has(concept)) issues.push(`${where}: unknown concept "${concept}"`);
      for (const source of puzzle.sources) {
        const declared = JSON.stringify(source);
        const other = seenSources.get(source.id) ?? (context.sources.has(source.id) ? JSON.stringify(context.sources.get(source.id)) : undefined);
        if (other !== undefined && other !== declared) issues.push(`${where}: source "${source.id}" is declared differently elsewhere`);
        seenSources.set(source.id, declared);
      }
    }
  }
  return { packs, issues };
}

/** The pack and puzzle a puzzle id belongs to. */
export function findPackPuzzle<P extends Pick<PuzzlePack, "id" | "puzzles">>(packs: readonly P[], puzzleId: string): { pack: P; puzzle: P["puzzles"][number] } | undefined {
  for (const pack of packs) {
    const puzzle = pack.puzzles.find((item) => item.id === puzzleId);
    if (puzzle) return { pack, puzzle };
  }
  return undefined;
}

// --- What's stored ----------------------------------------------------------------

export const packExplorationId = (packId: string) => explorationId("puzzle-pack", packId);

/**
 * Puzzles in a pack whose answer was shown ("Show me the answer", or Groups of three after the last mistake), from
 * its Exploration's `shownPuzzles` (4.9). Not a schema field: the loose Exploration schema keeps it, so older
 * versions read, sync and export the record unchanged, and it's read defensively here, like a case file's
 * `activityStates`. A shown puzzle isn't solved, but it counts as done, so the pack moves on past it.
 */
export function shownInPack(exploration: Exploration | undefined, pack: Pick<PuzzlePack, "puzzles">): string[] {
  const stored = (exploration as { shownPuzzles?: unknown } | undefined)?.shownPuzzles;
  if (!Array.isArray(stored)) return [];
  const ids = new Set(pack.puzzles.map((puzzle) => puzzle.id));
  return stored.filter((id): id is string => typeof id === "string" && ids.has(id));
}

/** Puzzles solved in a pack (found, not shown), from its Exploration. Only ids still in the pack count. */
export function solvedInPack(exploration: Pick<Exploration, "completedActivities"> | undefined, pack: Pick<PuzzlePack, "puzzles">): string[] {
  const ids = new Set(pack.puzzles.map((puzzle) => puzzle.id));
  return (exploration?.completedActivities ?? []).filter((id) => ids.has(id));
}

/** A pack's Exploration before anything in it is done. */
const newPackExploration = (packId: string, now: string): Exploration => ({
  id: packExplorationId(packId),
  kind: "puzzle-pack",
  contentId: packId,
  firstAt: now,
  updatedAt: now,
  completedActivities: [],
  vocabulary: [],
  highlights: [],
  note: "",
});

/** The pack's Exploration with one more puzzle solved. Solving it again changes nothing. */
export function withSolvedPuzzle(exploration: Exploration | undefined, packId: string, puzzleId: string, now: string): Exploration {
  const base = exploration ?? newPackExploration(packId, now);
  if (base.completedActivities.includes(puzzleId)) return base;
  return { ...base, completedActivities: [...base.completedActivities, puzzleId], updatedAt: now };
}

/** The pack's Exploration with one more puzzle's answer shown. Showing it again, or after it was solved, changes nothing. */
export function withShownPuzzle(exploration: Exploration | undefined, packId: string, puzzleId: string, now: string): Exploration {
  const base = exploration ?? newPackExploration(packId, now);
  const stored = (base as { shownPuzzles?: unknown }).shownPuzzles;
  const shown = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : [];
  if (base.completedActivities.includes(puzzleId) || shown.includes(puzzleId)) return base;
  return { ...base, shownPuzzles: [...shown, puzzleId], updatedAt: now };
}

// --- What a pack holds, and how far along it is ---------------------------------------

/** About how long a pack takes: the sum of its puzzles' own estimates (DAILY_TYPE_MINUTES). */
export const packMinutes = (pack: Pick<PuzzlePack, "puzzles">): number => pack.puzzles.reduce((sum, puzzle) => sum + DAILY_TYPE_MINUTES[puzzle.type], 0);

/** The games in a pack, in the order they're first played, each with how many of its puzzles use it. */
export function packGames(pack: Pick<PuzzlePack, "puzzles">): { type: DailyType; count: number }[] {
  const counts = new Map<DailyType, number>();
  for (const puzzle of pack.puzzles) counts.set(puzzle.type, (counts.get(puzzle.type) ?? 0) + 1);
  return [...counts].map(([type, count]) => ({ type, count }));
}

export type PackPuzzleStatus = "solved" | "shown" | "open";

export interface PackProgress {
  /** Each puzzle's status, by id. Solved wins over shown (a shown puzzle can be played again and solved). */
  status: Map<string, PackPuzzleStatus>;
  /** Solved or shown. */
  done: number;
  total: number;
  /** The first puzzle not done (index in the pack), or null when every one is. */
  next: number | null;
  complete: boolean;
}

/** How far along a pack is: derived from what's stored, never stored itself. */
export function packProgress(exploration: Exploration | undefined, pack: Pick<PuzzlePack, "puzzles">): PackProgress {
  const solved = new Set(solvedInPack(exploration, pack));
  const shown = new Set(shownInPack(exploration, pack));
  const status = new Map<string, PackPuzzleStatus>(pack.puzzles.map((puzzle) => [puzzle.id, solved.has(puzzle.id) ? "solved" : shown.has(puzzle.id) ? "shown" : "open"]));
  const index = pack.puzzles.findIndex((puzzle) => status.get(puzzle.id) === "open");
  const done = pack.puzzles.length - [...status.values()].filter((value) => value === "open").length;
  return { status, done, total: pack.puzzles.length, next: index === -1 ? null : index, complete: index === -1 };
}
