/**
 * "Save as a Discovery Card" after a daily puzzle. Created only when the
 * learner asks. The card keeps the verses shown with the answer (so the Map
 * shows them as scripture), Gospel Labs' explanation as its labeled summary,
 * and the reflection question. Nothing about how the puzzle went is on it.
 */
import { snapshotSource } from "../study/cards/common";
import type { Source } from "../study/content-schema";
import { discoveryDataVersion, type DiscoveryCard } from "../study/user-data";
import type { Puzzle } from "./schema";
import { answerOption } from "./who-am-i";

const CHAPTER = /^(.+ \d+):/;

/** What the puzzle was about, for the card and history: the person or thing, or the verse. */
export function puzzleAnswerLabel(puzzle: Puzzle): string {
  if (puzzle.type === "who-am-i") return answerOption(puzzle).text;
  const source = puzzle.sources.find((item) => item.id === puzzle.content.sourceId);
  const chapter = source ? CHAPTER.exec(source.label)?.[1] : undefined;
  return chapter ? `${chapter}:${puzzle.content.verse}` : puzzle.title;
}

/** The verses shown with the answer, in order. */
export const referenceSources = (puzzle: Puzzle): Source[] =>
  puzzle.references.map((id) => puzzle.sources.find((source) => source.id === id)).filter((source): source is Source => !!source);

/** Where a puzzle's card came from: the daily puzzle, or a puzzle pack (4.4). */
export type PuzzleCardOrigin = "daily" | "pack-puzzle";

export function puzzleDiscoveryCard({ puzzle, origin, id, now }: { puzzle: Puzzle; origin: PuzzleCardOrigin; id: string; now: Date }): DiscoveryCard {
  const at = now.toISOString();
  return {
    id,
    // Daily cards are stamped 2 and pack cards 3, so versions that don't know the origin keep them as stored (see user-data.ts).
    dataVersion: discoveryDataVersion({ origin: { kind: origin } }),
    createdAt: at,
    updatedAt: at,
    origin: { kind: origin, contentId: puzzle.id },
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

export const dailyDiscoveryCard = ({ puzzle, id, now }: { puzzle: Puzzle; id: string; now: Date }): DiscoveryCard =>
  puzzleDiscoveryCard({ puzzle, origin: "daily", id, now });

/** The card already saved from this puzzle, if any. */
export function findDailyCard<T extends Pick<DiscoveryCard, "origin" | "createdAt">>(
  cards: readonly T[],
  puzzleId: string,
  origin: PuzzleCardOrigin = "daily",
): T | undefined {
  return cards
    .filter((card) => card.origin.kind === origin && card.origin.contentId === puzzleId)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
}

/** What a list of puzzles (history, the Home card) needs, without the clues or the verses. */
export interface PuzzleSummary {
  id: string;
  date: string;
  type: Puzzle["type"];
  title: string;
  /** Shown only for puzzles already played or in the past. */
  answer: string;
}

export const puzzleSummary = (puzzle: Puzzle & { date: string }): PuzzleSummary => ({
  id: puzzle.id,
  date: puzzle.date,
  type: puzzle.type,
  title: puzzle.title,
  answer: puzzleAnswerLabel(puzzle),
});
