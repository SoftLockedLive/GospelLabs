/**
 * Home's "Keep playing" (4.5): once today's puzzle is done, a few pack puzzles not yet solved (the button opens the
 * first, "More puzzles" lists them all). Packs already
 * started come first, so a learner partway through one is offered its next puzzle; then the others in their
 * order. One puzzle from each pack in turn, so the row mixes topics.
 */
import { packExplorationId } from "@/domain/daily/packs";
import type { DailyType } from "@/domain/daily/schema";
import type { Exploration } from "@/domain/study/user-data";

/** A pack puzzle without its answer or content: all Home needs. */
export interface PackPuzzleSummary {
  id: string;
  type: DailyType;
  title: string;
}

export interface PackSummary {
  id: string;
  title: string;
  puzzles: PackPuzzleSummary[];
}

export interface KeepPlayingItem {
  pack: Pick<PackSummary, "id" | "title">;
  puzzle: PackPuzzleSummary;
}

export const KEEP_PLAYING_COUNT = 3;

export function keepPlaying(
  packs: readonly PackSummary[],
  explorations: readonly Pick<Exploration, "id" | "completedActivities">[],
  limit = KEEP_PLAYING_COUNT,
): KeepPlayingItem[] {
  const queues = packs
    .map((pack) => {
      // As solvedInPack (domain/daily/packs), which needs whole puzzles: only ids still in the pack count.
      const solved = new Set(explorations.find((record) => record.id === packExplorationId(pack.id))?.completedActivities ?? []);
      const left = pack.puzzles.filter((puzzle) => !solved.has(puzzle.id));
      return { pack, started: left.length < pack.puzzles.length, left };
    })
    .filter((queue) => queue.left.length > 0)
    // A stable sort: started packs first, otherwise the packs' own order.
    .sort((a, b) => Number(b.started) - Number(a.started));

  const items: KeepPlayingItem[] = [];
  for (let round = 0; items.length < limit; round++) {
    const before = items.length;
    for (const { pack, left } of queues) {
      if (items.length >= limit) break;
      const puzzle = left[round];
      if (puzzle) items.push({ pack: { id: pack.id, title: pack.title }, puzzle });
    }
    if (items.length === before) break;
  }
  return items;
}
