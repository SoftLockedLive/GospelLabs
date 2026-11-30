"use client";

/**
 * What the daily puzzle stores on this device: one result per date, saved
 * when today's puzzle is finished (never for practice), and, only when the
 * learner asks, a Discovery Card.
 */
import { puzzleDiscoveryCard, type PuzzleCardOrigin } from "@/domain/daily/card";
import type { DailyResult } from "@/domain/daily/results";
import type { Puzzle } from "@/domain/daily/schema";
import type { DiscoveryCard } from "@/domain/study/user-data";
import { createId } from "@/lib/ids";
import { getStudyRepository } from "@/persistence/client";

/** Saves today's result. If the date already has one (another tab), that one is kept and returned. */
export const saveDailyResult = (result: DailyResult): Promise<DailyResult> => getStudyRepository().recordDailyResult(result);

/** Saves a puzzle's Discovery Card: today's or a past daily puzzle's, or (4.4) a puzzle pack's. */
export const saveDailyCard = (puzzle: Puzzle, origin: PuzzleCardOrigin = "daily"): Promise<DiscoveryCard> =>
  getStudyRepository().discoveries.put(puzzleDiscoveryCard({ puzzle, origin, id: createId(), now: new Date() }));
