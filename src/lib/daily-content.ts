/**
 * The validated daily puzzles and their schedule. Validation runs when this
 * module first loads (at build time for static pages), so a puzzle that
 * breaks a rule fails the build instead of shipping. Server pages only: it
 * reads all study content to check each puzzle's related step and concepts.
 *
 * Every puzzle ships while it is an AI draft (reviewStatus "ai-draft"): the
 * daily puzzle needs a puzzle every day, and each one says it's a draft in
 * reviewStatus until the owner reviews it.
 */
import { RAW_DAILY_PUZZLES, RAW_DAILY_SCHEDULE } from "@/content/daily";
import type { DateKey } from "@/domain/daily/date";
import type { StepSummary } from "@/domain/daily/keep-going";
import { scheduledType } from "@/domain/daily/rotation";
import { dailyContentSchema, dailyScheduleSchema, type DailyPuzzle, type DailySchedule } from "@/domain/daily/schema";
import { getSource, listConnectSessions, listPassages, STUDY_CONTENT } from "./study-content";

export interface DailyContent {
  puzzles: DailyPuzzle[];
  schedule: DailySchedule;
}

/** Problems with the daily content, as "where: what" lines. Empty when it's all valid. */
export function dailyContentIssues(rawPuzzles: unknown, rawSchedule: unknown): { content?: DailyContent; issues: string[] } {
  const issues: string[] = [];
  const schedule = dailyScheduleSchema.safeParse(rawSchedule);
  if (!schedule.success) issues.push(...schedule.error.issues.map((issue) => `schedule.json ${issue.path.join(".")}: ${issue.message}`));
  const parsed = dailyContentSchema.safeParse(rawPuzzles);
  if (!parsed.success) issues.push(...parsed.error.issues.map((issue) => `puzzles.json ${issue.path.join(".")}: ${issue.message}`));
  if (!schedule.success || !parsed.success) return { issues };

  const puzzles = parsed.data.puzzles;
  const seenIds = new Set<string>();
  const seenDates = new Set<DateKey>();
  const readyPassages = new Set(listPassages().map((passage) => passage.id));
  const readySessions = new Set(listConnectSessions().map((session) => session.id));
  for (const puzzle of puzzles) {
    const where = `puzzles.json ${puzzle.id}`;
    if (seenIds.has(puzzle.id)) issues.push(`${where}: another puzzle has this id`);
    if (seenDates.has(puzzle.date)) issues.push(`${where}: another puzzle is on ${puzzle.date}`);
    seenIds.add(puzzle.id);
    seenDates.add(puzzle.date);
    const expected = scheduledType(schedule.data, puzzle.date);
    if (puzzle.type !== expected) issues.push(`${where}: ${puzzle.date} is scheduled for ${expected}, not ${puzzle.type}`);
    if (puzzle.related) {
      const known = puzzle.related.kind === "passage" ? readyPassages : readySessions;
      if (!known.has(puzzle.related.id)) issues.push(`${where}: related ${puzzle.related.kind} "${puzzle.related.id}" isn't published`);
    }
    for (const concept of puzzle.concepts) {
      if (!STUDY_CONTENT.concepts.has(concept)) issues.push(`${where}: unknown concept "${concept}"`);
    }
    for (const source of puzzle.sources) {
      // An id used elsewhere in the study content must mean the same source.
      const other = STUDY_CONTENT.sources.get(source.id);
      if (other && JSON.stringify(other) !== JSON.stringify(source)) issues.push(`${where}: source "${source.id}" differs from the one in study content`);
    }
  }
  return { content: { puzzles: [...puzzles].sort((a, b) => a.date.localeCompare(b.date)), schedule: schedule.data }, issues };
}

function loadDailyContent(): DailyContent {
  const { content, issues } = dailyContentIssues(RAW_DAILY_PUZZLES, RAW_DAILY_SCHEDULE);
  if (!content || issues.length > 0) {
    throw new Error(`Daily puzzles have ${issues.length} problem${issues.length === 1 ? "" : "s"}:\n${issues.map((line) => `  - ${line}`).join("\n")}`);
  }
  return content;
}

export const DAILY_CONTENT: DailyContent = loadDailyContent();

/** Short related steps "Keep going" can offer: published passages and Connect sessions. */
export function keepGoingSteps(): StepSummary[] {
  return [
    ...listPassages().map((passage) => ({
      kind: "passage" as const,
      id: passage.id,
      title: passage.title,
      reference: getSource(passage.sourceId)?.label ?? "",
      concepts: passage.themes.map((theme) => theme.conceptId),
    })),
    ...listConnectSessions().map((session) => ({
      kind: "connect" as const,
      id: session.id,
      title: session.title,
      reference: getSource(session.sourceId)?.label ?? "",
    })),
  ];
}
