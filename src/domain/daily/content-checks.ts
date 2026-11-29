/**
 * The whole-file checks for the daily puzzles, shared by the build (src/lib/daily-content.ts) and the
 * local content editor (scripts/editor/): both files valid, one puzzle per id and per date, each puzzle of
 * the type its date is scheduled for, its related step published, its concepts known, and any source id it
 * shares with the study content declared the same way.
 */
import type { Source } from "../study/content-schema";
import type { DateKey } from "./date";
import { scheduledType } from "./rotation";
import { dailyContentSchema, dailyScheduleSchema, type DailyPuzzle, type DailySchedule } from "./schema";

export interface DailyContent {
  puzzles: DailyPuzzle[];
  schedule: DailySchedule;
}

/** What the checks need from the study content: what's published, and its sources. */
export interface DailyCheckContext {
  passages: ReadonlySet<string>;
  sessions: ReadonlySet<string>;
  concepts: ReadonlySet<string>;
  sources: ReadonlyMap<string, Source>;
}

export function checkDailyContent(rawPuzzles: unknown, rawSchedule: unknown, context: DailyCheckContext): { content?: DailyContent; issues: string[] } {
  const issues: string[] = [];
  const schedule = dailyScheduleSchema.safeParse(rawSchedule);
  if (!schedule.success) issues.push(...schedule.error.issues.map((issue) => `schedule.json ${issue.path.join(".")}: ${issue.message}`));
  const parsed = dailyContentSchema.safeParse(rawPuzzles);
  if (!parsed.success) issues.push(...parsed.error.issues.map((issue) => `puzzles.json ${issue.path.join(".")}: ${issue.message}`));
  if (!schedule.success || !parsed.success) return { issues };

  const puzzles = parsed.data.puzzles;
  const seenIds = new Set<string>();
  const seenDates = new Set<DateKey>();
  for (const puzzle of puzzles) {
    const where = `puzzles.json ${puzzle.id}`;
    if (seenIds.has(puzzle.id)) issues.push(`${where}: another puzzle has this id`);
    if (seenDates.has(puzzle.date)) issues.push(`${where}: another puzzle is on ${puzzle.date}`);
    seenIds.add(puzzle.id);
    seenDates.add(puzzle.date);
    const expected = scheduledType(schedule.data, puzzle.date);
    if (puzzle.type !== expected) issues.push(`${where}: ${puzzle.date} is scheduled for ${expected}, not ${puzzle.type}`);
    if (puzzle.related) {
      const known = puzzle.related.kind === "passage" ? context.passages : context.sessions;
      if (!known.has(puzzle.related.id)) issues.push(`${where}: related ${puzzle.related.kind} "${puzzle.related.id}" isn't published`);
    }
    for (const concept of puzzle.concepts) {
      if (!context.concepts.has(concept)) issues.push(`${where}: unknown concept "${concept}"`);
    }
    for (const source of puzzle.sources) {
      const other = context.sources.get(source.id);
      if (other && JSON.stringify(other) !== JSON.stringify(source)) issues.push(`${where}: source "${source.id}" differs from the one in study content`);
    }
  }
  return { content: { puzzles: [...puzzles].sort((a, b) => a.date.localeCompare(b.date)), schedule: schedule.data }, issues };
}
