/**
 * The validated puzzle packs (4.4). Validation runs when this module first loads (at build time for static pages),
 * so a pack that breaks a rule fails the build instead of shipping. Server pages only: it reads the daily puzzles and
 * the study content to check answers, related steps and concepts.
 */
import { PUZZLE_PACK_FILES } from "@/content/puzzle-packs";
import { checkPuzzlePacks, type PuzzlePack } from "@/domain/daily/packs";
import { DAILY_CONTENT } from "./daily-content";
import { listConnectSessions, listPassages, STUDY_CONTENT } from "./study-content";

/** Problems with the puzzle packs, as "where: what" lines. */
export const puzzlePackIssues = (rawPacks: Record<string, unknown>) =>
  checkPuzzlePacks(rawPacks, DAILY_CONTENT.puzzles, {
    passages: new Set(listPassages().map((passage) => passage.id)),
    sessions: new Set(listConnectSessions().map((session) => session.id)),
    concepts: new Set(STUDY_CONTENT.concepts.keys()),
    sources: STUDY_CONTENT.sources,
  });

function loadPuzzlePacks(): PuzzlePack[] {
  const { packs, issues } = puzzlePackIssues(PUZZLE_PACK_FILES);
  if (issues.length > 0) throw new Error(`Puzzle packs have ${issues.length} problem${issues.length === 1 ? "" : "s"}:\n${issues.map((line) => `  - ${line}`).join("\n")}`);
  return packs;
}

export const PUZZLE_PACKS: PuzzlePack[] = loadPuzzlePacks();

/** Drafts are hidden from learners in production builds, as with all study content. */
const showDrafts = process.env.NODE_ENV === "development";
export const listPuzzlePacks = (): PuzzlePack[] => PUZZLE_PACKS.filter((pack) => showDrafts || pack.status === "ready");
