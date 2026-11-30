/**
 * "Save as a Discovery Card" after a daily puzzle. Created only when the
 * learner asks. The card keeps the verses shown with the answer (so the Map
 * shows them as scripture), Gospel Labs' explanation as its labeled summary,
 * and the reflection question. Nothing about how the puzzle went is on it.
 */
import { snapshotSource } from "../study/cards/common";
import type { Source } from "../study/content-schema";
import { DISCOVERY_DATA_VERSION, type DiscoveryCard } from "../study/user-data";
import type { DailyPuzzle } from "./schema";
import { answerOption } from "./who-am-i";

const CHAPTER = /^(.+ \d+):/;

/** What the puzzle was about, for the card and history: the person or thing, or the verse. */
export function puzzleAnswerLabel(puzzle: DailyPuzzle): string {
  if (puzzle.type === "who-am-i") return answerOption(puzzle).text;
  const source = puzzle.sources.find((item) => item.id === puzzle.content.sourceId);
  const chapter = source ? CHAPTER.exec(source.label)?.[1] : undefined;
  return chapter ? `${chapter}:${puzzle.content.verse}` : puzzle.title;
}

/** The verses shown with the answer, in order. */
export const referenceSources = (puzzle: DailyPuzzle): Source[] =>
  puzzle.references.map((id) => puzzle.sources.find((source) => source.id === id)).filter((source): source is Source => !!source);

export function dailyDiscoveryCard({ puzzle, id, now }: { puzzle: DailyPuzzle; id: string; now: Date }): DiscoveryCard {
  const at = now.toISOString();
  return {
    id,
    // Stamped 2 so versions before 4.0, which don't know the "daily" origin, keep it as stored (see user-data.ts).
    dataVersion: DISCOVERY_DATA_VERSION,
    createdAt: at,
    updatedAt: at,
    origin: { kind: "daily", contentId: puzzle.id },
    title: puzzleAnswerLabel(puzzle),
    ...(puzzle.reflection ? { question: puzzle.reflection } : {}),
    summary: `${puzzle.context} ${puzzle.explanation}`,
    sources: referenceSources(puzzle).map(snapshotSource),
    concepts: [],
    connections: [],
    highlights: [],
    notes: "",
  };
}

/** The card already saved from this puzzle, if any. */
export function findDailyCard<T extends Pick<DiscoveryCard, "origin" | "createdAt">>(cards: readonly T[], puzzleId: string): T | undefined {
  return cards
    .filter((card) => card.origin.kind === "daily" && card.origin.contentId === puzzleId)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
}

/** What a list of puzzles (history, the Home card) needs, without the clues or the verses. */
export interface PuzzleSummary {
  id: string;
  date: string;
  type: DailyPuzzle["type"];
  title: string;
  /** Shown only for puzzles already played or in the past. */
  answer: string;
}

export const puzzleSummary = (puzzle: DailyPuzzle): PuzzleSummary => ({
  id: puzzle.id,
  date: puzzle.date,
  type: puzzle.type,
  title: puzzle.title,
  answer: puzzleAnswerLabel(puzzle),
});
