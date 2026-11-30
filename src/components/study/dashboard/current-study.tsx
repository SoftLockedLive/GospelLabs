"use client";

import { BookOpen, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArtImage } from "@/components/ui/art-image";
import { ProgressPath, pathFromCounts } from "@/components/ui/progress-path";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import type { StudyPositionSummary, Suggestion } from "@/domain/study/suggestions";
import type { StudyProgress } from "@/domain/study/user-data";
import { investigateHref, personalStudyHref, resumeInvestigationHref, studyInvestigationHref } from "@/lib/routes";
import type { InvestigationSummary } from "./types";

export type StudyFocus =
  | { kind: "loading" }
  | { kind: "continue"; investigation: InvestigationSummary; progress: StudyProgress; position: StudyPositionSummary }
  | { kind: "start"; suggestion: Suggestion }
  /** Nothing to suggest: no guided studies are published yet (or, defensively, none can be offered). */
  | { kind: "browse"; hasInvestigations: boolean };

/**
 * The study to pick up or start next (4.5: below the puzzles and Connect): one secondary row, the whole row a
 * link, with a small square of its painting, its title, and what tapping does. Home's one primary button is the
 * puzzle's.
 */
export function CurrentStudy({ focus }: { focus: StudyFocus }) {
  return (
    <section aria-label="Your study" className="w-full max-w-xl min-w-0">
      {focus.kind === "loading" && <StudySkeleton />}
      {focus.kind === "continue" && <ContinueStudy {...focus} />}
      {focus.kind === "start" && <StartStudy suggestion={focus.suggestion} />}
      {focus.kind === "browse" && <BrowseStudy hasInvestigations={focus.hasInvestigations} />}
    </section>
  );
}

function StudySkeleton() {
  return (
    <div role="status" aria-label="Loading your study" className="flex gap-4 border-y border-line py-3">
      <Skeleton className="size-20 shrink-0" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-6 w-4/5" />
        <SkeletonText lines={1} />
      </div>
    </div>
  );
}

interface StudyRowProps {
  href: string;
  kicker: string;
  title: string;
  /** The painting; none for the browse rows. */
  art?: string;
  /** What tapping does, in the accent: "Start this study". */
  action: string;
  children?: ReactNode;
}

/** Painting, kicker, serif title, details, and the action, as one tappable row between hairlines. */
function StudyRow({ href, kicker, title, art, action, children }: StudyRowProps) {
  return (
    <Link href={href} className="motion-reveal group flex items-center gap-4 border-y border-line py-3 hover:bg-surface-raised sm:px-2">
      {art && <ArtImage use={art} ratio="square" decorative sizes="5rem" className="size-20 shrink-0 rounded-lg" />}
      <span className="min-w-0 flex-1">
        <span className="kicker block text-muted">{kicker}</span>
        <h2 className="mt-0.5 font-serif text-xl leading-snug font-medium text-balance text-fg">{title}</h2>
        {children}
        <span className="mt-1 block text-[0.9375rem] font-semibold text-accent group-hover:text-accent-strong">{action}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function ContinueStudy({ investigation, position }: Extract<StudyFocus, { kind: "continue" }>) {
  return (
    <StudyRow
      href={resumeInvestigationHref(investigation.id)}
      kicker="Pick up where you left off"
      title={investigation.title}
      art={investigation.id}
      action="Continue studying"
    >
      <span className="mt-0.5 block text-sm text-muted">{position.inBranch ? "Exploring a side question" : `Step ${position.step} of ${position.total}`}</span>
      <ProgressPath
        size="sm"
        steps={pathFromCounts(position.total, Math.max(position.step - 1, 0))}
        label={`Step ${position.step} of ${position.total}`}
        className="mt-1.5 max-w-48"
      />
    </StudyRow>
  );
}

function StartStudy({ suggestion }: { suggestion: Suggestion }) {
  const { investigation } = suggestion;
  const steps = investigation.steps.length;
  return (
    <StudyRow href={studyInvestigationHref(investigation.id)} kicker="Up next" title={investigation.title} art={investigation.id} action="Start this study">
      <span className="mt-0.5 block text-sm text-muted">
        <span className="sr-only">Time: </span>About {investigation.estimatedMinutes} min
        <span aria-hidden className="mx-1.5">
          ·
        </span>
        <span className="sr-only">, </span>
        {steps} {steps === 1 ? "step" : "steps"}
      </span>
    </StudyRow>
  );
}

function BrowseStudy({ hasInvestigations }: { hasInvestigations: boolean }) {
  if (hasInvestigations) {
    return <StudyRow href={investigateHref()} kicker="Guided studies" title="Find your next question" action="All guided studies" />;
  }
  // Guided studies aren't published yet: offer Personal Study instead.
  return (
    <>
      <StudyRow href={personalStudyHref()} kicker="Personal Study" title="Pick a passage" action="Start Personal Study" />
      <Link href="/questions" className="mt-2 flex min-h-11 w-fit items-center gap-2 rounded-lg text-sm font-semibold text-accent hover:text-accent-strong">
        <BookOpen aria-hidden className="size-4" />
        Browse the Question Bank
      </Link>
    </>
  );
}
