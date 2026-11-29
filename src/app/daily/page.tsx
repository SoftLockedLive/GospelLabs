import type { Metadata } from "next";
import { Suspense } from "react";
import { ReadingContainer } from "@/components/layout/app-shell";
import { DailyLoading, DailyView } from "@/components/daily/daily-view";
import { DAILY_CONTENT, keepGoingSteps } from "@/lib/daily-content";

export const metadata: Metadata = {
  title: "Today’s puzzle",
  description: "A short daily scripture puzzle: read the verses to solve it, then see what they say.",
};

/**
 * The daily puzzle. Every puzzle is in the page, so any of them works offline; which one is today's is
 * decided in the browser, from the device's own calendar date.
 */
export default function DailyPage() {
  return (
    <ReadingContainer>
      {/* ?date= and ?puzzle= are read in the browser, so the static page renders the loading frame first. */}
      <Suspense fallback={<DailyLoading />}>
        <DailyView puzzles={DAILY_CONTENT.puzzles} schedule={{ startDate: DAILY_CONTENT.schedule.startDate }} steps={keepGoingSteps()} />
      </Suspense>
    </ReadingContainer>
  );
}
