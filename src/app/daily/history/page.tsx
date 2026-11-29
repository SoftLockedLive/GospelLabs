import type { Metadata } from "next";
import { HistoryView } from "@/components/daily/history-view";
import { ReadingContainer } from "@/components/layout/app-shell";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { puzzleSummary } from "@/domain/daily/card";
import { DAILY_CONTENT } from "@/lib/daily-content";
import { dailyHref } from "@/lib/routes";

export const metadata: Metadata = { title: "Past puzzles" };

export default function DailyHistoryPage() {
  return (
    <ReadingContainer className="flex flex-col gap-6">
      <BackLink href={dailyHref()}>Today’s puzzle</BackLink>
      <PageHeader title="Past puzzles" description="Play any of them again for practice." />
      <HistoryView puzzles={DAILY_CONTENT.puzzles.map(puzzleSummary)} />
    </ReadingContainer>
  );
}
