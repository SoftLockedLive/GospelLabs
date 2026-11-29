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
import { checkDailyContent, type DailyContent } from "@/domain/daily/content-checks";
import type { StepSummary } from "@/domain/daily/keep-going";
import { getSource, listConnectSessions, listPassages, STUDY_CONTENT } from "./study-content";

/** Problems with the daily content, as "where: what" lines, checked against the published study content. */
export const dailyContentIssues = (rawPuzzles: unknown, rawSchedule: unknown) =>
  checkDailyContent(rawPuzzles, rawSchedule, {
    passages: new Set(listPassages().map((passage) => passage.id)),
    sessions: new Set(listConnectSessions().map((session) => session.id)),
    concepts: new Set(STUDY_CONTENT.concepts.keys()),
    sources: STUDY_CONTENT.sources,
  });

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
