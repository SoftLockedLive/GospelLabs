"use client";

import { ArrowRight, DatabaseZap } from "lucide-react";
import Link from "next/link";
import { WelcomeCard } from "@/components/release/welcome-card";
import { AdventHomeRow } from "@/components/study/advent/advent-entry";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { inProgressInvestigations, studyPosition, suggestInvestigations } from "@/domain/study/suggestions";
import { usePreferences } from "@/lib/preferences";
import { investigateHref } from "@/lib/routes";
import { useDiscoveryCards, useExplorations, useStudyProgressList } from "@/persistence/study-hooks";
import { ContinueList } from "./continue-list";
import { CurrentStudy, type StudyFocus } from "./current-study";
import { DashboardHero } from "./dashboard-hero";
import { DashboardSection } from "./dashboard-section";
import { InvestigationCard } from "./investigation-card";
import { RECENT_DISCOVERIES, RecentDiscoveries } from "./recent-discoveries";
import { WhatsNewRow } from "./whats-new-row";
import { ConnectCard } from "./connect-card";
import { TodayPuzzle } from "./today-puzzle";
import type { DashboardContent } from "./types";
import { useClientDate } from "./use-client-date";

const SUGGESTION_COUNT = 3;

/**
 * Home (4.5: puzzles first). Content summaries come from the page; everything personal (progress, discoveries,
 * the name) is read live from this device. The greeting, today's puzzle, big (one primary button), and once it's done
 * more pack puzzles; then today's Connect moment, the current study and Recommended (smaller), recent
 * discoveries (once there are any), and what's new. Every other way to study is on the Study tab.
 */
export function StudyDashboard({ content }: { content: DashboardContent }) {
  const { displayName } = usePreferences();
  const now = useClientDate();
  const progressState = useStudyProgressList();
  const discoveriesState = useDiscoveryCards();
  const connectState = useExplorations("connect");

  const storageError =
    progressState.status === "error" ? progressState.error : discoveriesState.status === "error" ? discoveriesState.error : null;
  const loading = !storageError && (progressState.status === "loading" || discoveriesState.status === "loading");
  const progress = progressState.status === "ready" ? progressState.value.records : [];
  const discoveries = discoveriesState.status === "ready" ? discoveriesState.value.records : [];

  const inProgress = inProgressInvestigations(progress, content.investigations);
  const current = inProgress[0];
  const suggestions = suggestInvestigations({
    investigations: content.investigations,
    progress,
    discoveries,
    limit: SUGGESTION_COUNT + 1,
  });

  let focus: StudyFocus;
  if (loading) focus = { kind: "loading" };
  else if (current) focus = { kind: "continue", ...current, position: studyPosition(current.progress, current.investigation) };
  else if (suggestions[0]) focus = { kind: "start", suggestion: suggestions[0] };
  else focus = { kind: "browse", hasInvestigations: content.investigations.length > 0 };

  // Don't offer the hero's investigation twice.
  const listed = focus.kind === "start" ? suggestions.slice(1) : suggestions.slice(0, SUGGESTION_COUNT);

  const othersInProgress = inProgress.slice(1);

  const recentCards = [...discoveries].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, RECENT_DISCOVERIES);

  return (
    <div className="flex flex-col gap-10 sm:gap-14">
      <DashboardHero now={now} name={displayName?.trim() || undefined}>
        {/* Phones and tablets: one column (puzzle, welcome, Connect). From xl, today's puzzle and today's Connect
            moment sit side by side as the two cards of today, the same height; the welcome row spans below them. */}
        <div className="grid grid-cols-1 gap-10 sm:gap-14 xl:grid-cols-2 xl:gap-x-6 xl:gap-y-8">
          <div className="flex min-w-0 flex-col xl:col-start-1 xl:row-start-1">
            {content.daily && <TodayPuzzle content={content.daily} packs={content.packs ?? []} />}
            {/* December 1 to January 6 only. */}
            <AdventHomeRow className="mt-4 lg:max-w-none" />
          </div>

          {storageError && (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-soft p-4 sm:p-5 xl:col-span-2">
              <DatabaseZap aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
              <div>
                <p className="text-sm font-semibold text-fg">Your saved study couldn&rsquo;t be loaded</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {storageError.message} You can still open any study below.
                </p>
              </div>
            </div>
          )}

          {/* For someone new: after the puzzle, so its Play button stays on a phone's first screen. */}
          <WelcomeCard className="lg:max-w-none xl:col-span-2" />

          <ConnectCard
            sessions={content.connectSessions}
            explorations={connectState.status === "ready" ? connectState.value : []}
            now={now}
            headingLevel="h2"
            hero
            className="max-w-xl lg:max-w-none xl:col-start-2 xl:row-start-1"
          />
        </div>
      </DashboardHero>

      <div className="flex flex-col gap-6">
        <CurrentStudy focus={focus} />
        {!loading && othersInProgress.length > 0 && (
          <DashboardSection id="continue" title={focus.kind === "continue" ? "Also in progress" : "In progress"} className="max-w-xl lg:max-w-none">
            <ContinueList items={othersInProgress} now={now} />
          </DashboardSection>
        )}
      </div>

      {(loading || listed.length > 0) && (
        <DashboardSection
          id="suggested"
          title="Recommended"
          action={
            <Link href={investigateHref()} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
              All guided studies
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          }
        >
          {loading ? (
            <div role="status" aria-label="Loading suggestions" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: SUGGESTION_COUNT }, (_, i) => (
                <div key={i} className="flex gap-4">
                  <Skeleton className="size-20 shrink-0" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-5 w-3/4" />
                    <SkeletonText lines={2} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {listed.map((suggestion, index) => (
                <InvestigationCard key={suggestion.investigation.id} suggestion={suggestion} index={index} />
              ))}
            </div>
          )}
        </DashboardSection>
      )}

      {/* Only once there's something saved: no empty box on a first visit. */}
      {!loading && discoveries.length > 0 && (
        <DashboardSection
          id="discoveries"
          title="Your discoveries"
          action={<p className="text-sm text-muted">{discoveries.length === 1 ? "1 discovery" : `${discoveries.length} discoveries`}</p>}
        >
          <RecentDiscoveries cards={recentCards} now={now} />
        </DashboardSection>
      )}

      <WhatsNewRow />
    </div>
  );
}
