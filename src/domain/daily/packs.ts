/**
 * Puzzle packs (4.4): topic sets of puzzles to play any time from Study › Puzzles ("Miracles of Jesus",
 * "Christmas"). Each puzzle is a daily puzzle without a date, played with the same games and result screen.
 * Packs never touch the daily streak or history: what's kept is only which pack puzzles were solved, in one
 * Exploration per pack (kind "puzzle-pack"), which backups include.
 *
 * A pack puzzle never reuses a daily puzzle's answer (checked against every daily puzzle, past and upcoming), so a
 * pack can never spoil a day's puzzle.
 */
import { z } from "zod";
import { reviewStatusSchema } from "../review-status";
import { CONTENT_STATUSES, contentIdSchema } from "../study/content-schema";
import { explorationId, type Exploration } from "../study/user-data";
import type { DailyCheckContext } from "./content-checks";
import { packPuzzleSchema, type DailyPuzzle, type Puzzle } from "./schema";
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

/** Puzzles solved in a pack (found, not shown), from its Exploration. Only ids still in the pack count. */
export function solvedInPack(exploration: Pick<Exploration, "completedActivities"> | undefined, pack: Pick<PuzzlePack, "puzzles">): string[] {
  const ids = new Set(pack.puzzles.map((puzzle) => puzzle.id));
  return (exploration?.completedActivities ?? []).filter((id) => ids.has(id));
}

/** The pack's Exploration with one more puzzle solved. Solving it again changes nothing. */
export function withSolvedPuzzle(exploration: Exploration | undefined, packId: string, puzzleId: string, now: string): Exploration {
  const base: Exploration = exploration ?? {
    id: packExplorationId(packId),
    kind: "puzzle-pack",
    contentId: packId,
    firstAt: now,
    updatedAt: now,
    completedActivities: [],
    vocabulary: [],
    highlights: [],
    note: "",
  };
  if (base.completedActivities.includes(puzzleId)) return base;
  return { ...base, completedActivities: [...base.completedActivities, puzzleId], updatedAt: now };
}
