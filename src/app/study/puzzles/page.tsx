import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/layout/app-shell";
import { PuzzlesLoading, PuzzlesView } from "@/components/study/puzzles/puzzles-view";
import { puzzleSummary } from "@/domain/daily/card";
import { DAILY_CONTENT, keepGoingSteps } from "@/lib/daily-content";
import { listPuzzlePacks } from "@/lib/puzzle-packs";

export const metadata: Metadata = {
  title: "Puzzles",
  description: "Scripture puzzles to play any time: puzzle packs and past daily puzzles.",
};

/**
 * Study › Puzzles (4.4). Every pack puzzle is in the page, so any of them works offline; ?pack= and ?puzzle= are
 * read in the browser, so the static page renders the loading frame first.
 */
export default function PuzzlesPage() {
  const today = {
    puzzles: DAILY_CONTENT.puzzles.map(({ id, date, type, title }) => ({ id, date, type, title })),
    schedule: { startDate: DAILY_CONTENT.schedule.startDate },
  };
  return (
    <PageContainer className="flex max-w-3xl flex-col">
      <Suspense fallback={<PuzzlesLoading />}>
        <PuzzlesView packs={listPuzzlePacks()} today={today} daily={DAILY_CONTENT.puzzles.map(puzzleSummary)} steps={keepGoingSteps()} />
      </Suspense>
    </PageContainer>
  );
}
