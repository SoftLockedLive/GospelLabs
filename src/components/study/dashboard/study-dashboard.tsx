"use client";

import { ArrowRight, DatabaseZap } from "lucide-react";
import Link from "next/link";
import { DailyHomeCard } from "@/components/daily/daily-home-card";
import { WelcomeCard } from "@/components/release/welcome-card";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { inProgressInvestigations, studyPosition, suggestInvestigations } from "@/domain/study/suggestions";
import type { StudyLength } from "@/domain/study/vocabulary";
import { updatePreferences, usePreferences } from "@/lib/preferences";
import { investigateHref } from "@/lib/routes";
import { useInvestigationList } from "@/persistence/hooks";
import { useDiscoveryCards, useExplorations, useStudyProgressList } from "@/persistence/study-hooks";
import { ContinueList } from "./continue-list";
import { DashboardHero, type HeroFocus } from "./dashboard-hero";
import { DashboardSection } from "./dashboard-section";
import { InvestigationCard } from "./investigation-card";
import { RECENT_DISCOVERIES, RecentDiscoveries } from "./recent-discoveries";
import { WhatsNewRow } from "./whats-new-row";
import { ConnectCard } from "./connect-card";
import type { DashboardContent } from "./types";
import { useClientDate } from "./use-client-date";

const SUGGESTION_COUNT = 3;

/**
 * Home (4.1). Content summaries come from the page; everything personal
 * (progress, discoveries, research projects, the name) is read live from this
 * device. Today's puzzle on top, one clear next step, then what's in progress,
 * Recommended, today's Connect moment, recent discoveries, and what's new.
 * Every other way to study is on the Study tab.
 */
export function StudyDashboard({ content }: { content: DashboardContent }) {
  const { studyLength, displayName } = usePreferences();
  const now = useClientDate();
  const progressState = useStudyProgressList();
  const discoveriesState = useDiscoveryCards();
  const connectState = useExplorations("connect");
  const researchState = useInvestigationList();

  const storageError =
    progressState.status === "error" ? progressState.error : discoveriesState.status === "error" ? discoveriesState.error : null;
  // Research projects count too: the in-progress row appearing late pushed everything below it down.
  const loading =
    !storageError && (progressState.status === "loading" || discoveriesState.status === "loading" || researchState.status === "loading");
  const progress = progressState.status === "ready" ? progressState.value.records : [];
  const discoveries = discoveriesState.status === "ready" ? discoveriesState.value.records : [];

  const inProgress = inProgressInvestigations(progress, content.investigations);
  const current = inProgress[0];
  const suggestions = suggestInvestigations({
    investigations: content.investigations,
    progress,
    discoveries,
    length: studyLength,
    limit: SUGGESTION_COUNT + 1,
  });

  let focus: HeroFocus;
  if (loading) focus = { kind: "loading" };
  else if (current) focus = { kind: "continue", ...current, position: studyPosition(current.progress, current.investigation) };
  else if (suggestions[0]) focus = { kind: "start", suggestion: suggestions[0] };
  else focus = { kind: "browse", hasInvestigations: content.investigations.length > 0 };

  // Don't offer the hero's investigation twice.
  const listed = focus.kind === "start" ? suggestions.slice(1) : suggestions.slice(0, SUGGESTION_COUNT);

  const research =
    researchState.status === "ready" && researchState.value.investigations.length > 0
      ? { latest: researchState.value.investigations[0], count: researchState.value.investigations.length }
      : undefined;
  const othersInProgress = inProgress.slice(1);

  const recentCards = [...discoveries].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, RECENT_DISCOVERIES);
  const setLength = (length: StudyLength) => updatePreferences({ studyLength: length });

  return (
    <div className="flex flex-col gap-10 sm:gap-14">
      <DashboardHero
        now={now}
        length={studyLength}
        onLengthChange={setLength}
        focus={focus}
        daily={content.daily && <DailyHomeCard content={content.daily} />}
        name={displayName?.trim() || undefined}
      />

      {storageError && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-soft p-4 sm:p-5">
          <DatabaseZap aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          <div>
            <p className="text-sm font-semibold text-fg">Your saved study couldn&rsquo;t be loaded</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {storageError.message} You can still open any investigation or study tool below.
            </p>
          </div>
        </div>
      )}

      {/* For someone new: after the first study, so its Start button stays on a phone's first screen. */}
      <WelcomeCard />

      {!loading && (othersInProgress.length > 0 || research) && (
        <DashboardSection id="continue" title={focus.kind === "continue" ? "Also in progress" : "In progress"}>
          <ContinueList items={othersInProgress} research={research} now={now} />
        </DashboardSection>
      )}

      {(loading || listed.length > 0) && (
        <DashboardSection
          id="suggested"
          title="Recommended"
          action={
            <Link href={investigateHref()} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
              All investigations
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          }
        >
          {loading ? (
            <div role="status" aria-label="Loading suggestions" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: SUGGESTION_COUNT }, (_, i) => (
                <div key={i} className="flex gap-4 sm:flex-col">
                  <Skeleton className="size-24 shrink-0 sm:aspect-video sm:h-auto sm:w-full" />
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
                <InvestigationCard key={suggestion.investigation.id} suggestion={suggestion} length={studyLength} index={index} />
              ))}
            </div>
          )}
        </DashboardSection>
      )}

      <ConnectCard
        sessions={content.connectSessions}
        explorations={connectState.status === "ready" ? connectState.value : []}
        now={now}
        headingLevel="h2"
        className="max-w-xl"
      />

      <DashboardSection
        id="discoveries"
        title="Your discoveries"
        action={
          discoveries.length > 0 ? (
            <p className="text-sm text-muted">{discoveries.length === 1 ? "1 discovery" : `${discoveries.length} discoveries`}</p>
          ) : undefined
        }
      >
        {loading ? (
          <div role="status" aria-label="Loading your discoveries" className="flex flex-col gap-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        ) : (
          <RecentDiscoveries cards={recentCards} total={discoveries.length} now={now} />
        )}
      </DashboardSection>

      <WhatsNewRow />
    </div>
  );
}
