"use client";

import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArtImage } from "@/components/ui/art-image";
import { ButtonLink } from "@/components/ui/button";
import { ProgressPath, pathFromCounts } from "@/components/ui/progress-path";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { describeReason, type StudyPositionSummary, type Suggestion } from "@/domain/study/suggestions";
import type { StudyProgress } from "@/domain/study/user-data";
import { investigateHref, personalStudyHref, resumeInvestigationHref, studyInvestigationHref } from "@/lib/routes";
import type { InvestigationSummary } from "./types";

export type StudyFocus =
  | { kind: "loading" }
  | { kind: "continue"; investigation: InvestigationSummary; progress: StudyProgress; position: StudyPositionSummary }
  | { kind: "start"; suggestion: Suggestion }
  /** Nothing to suggest: no guided investigations are published yet (or, defensively, none can be offered). */
  | { kind: "browse"; hasInvestigations: boolean };

/**
 * The study to pick up or start next (4.5: below the puzzles and Connect, and smaller): a small square of its
 * painting, its title, and one secondary button, since the puzzle's Play is the main action on Home.
 */
export function CurrentStudy({ focus }: { focus: StudyFocus }) {
  return (
    <section aria-label="Your study" className="w-full max-w-xl min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-5">
      {focus.kind === "loading" && <StudySkeleton />}
      {focus.kind === "continue" && <ContinueStudy {...focus} />}
      {focus.kind === "start" && <StartStudy suggestion={focus.suggestion} />}
      {focus.kind === "browse" && <BrowseStudy hasInvestigations={focus.hasInvestigations} />}
    </section>
  );
}

function StudySkeleton() {
  return (
    <div role="status" aria-label="Loading your study" className="flex gap-4">
      <Skeleton className="size-20 shrink-0" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-6 w-4/5" />
        <SkeletonText lines={1} />
      </div>
    </div>
  );
}

/** Painting, kicker, and the serif title, side by side. */
function StudyTitle({ kicker, investigation, children }: { kicker: string; investigation: InvestigationSummary; children?: ReactNode }) {
  return (
    <div className="flex gap-4">
      <ArtImage use={investigation.id} ratio="square" decorative sizes="5rem" className="size-20 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <p className="kicker text-muted">{kicker}</p>
        <h2 className="mt-0.5 font-serif text-xl leading-snug font-medium text-balance text-fg">{investigation.title}</h2>
        {children}
      </div>
    </div>
  );
}

function ContinueStudy({ investigation, position }: Extract<StudyFocus, { kind: "continue" }>) {
  const label = position.inBranch ? "Exploring a side question" : `Step ${position.step} of ${position.total}`;
  return (
    <div className="motion-reveal">
      <StudyTitle kicker="Pick up where you left off" investigation={investigation}>
        <p className="mt-1 text-sm text-muted">{label}</p>
        <ProgressPath
          size="sm"
          steps={pathFromCounts(position.total, Math.max(position.step - 1, 0))}
          label={`Step ${position.step} of ${position.total}`}
          className="mt-2 max-w-48"
        />
      </StudyTitle>
      <ButtonLink href={resumeInvestigationHref(investigation.id)} variant="secondary" className="mt-4 w-full">
        Continue studying
        <ArrowRight aria-hidden />
      </ButtonLink>
    </div>
  );
}

function StartStudy({ suggestion }: { suggestion: Suggestion }) {
  const { investigation, reason } = suggestion;
  const steps = investigation.steps.length;
  return (
    <div className="motion-reveal">
      <StudyTitle kicker="Up next" investigation={investigation}>
        <p className="mt-1 text-sm text-muted">
          <span className="sr-only">Time: </span>About {investigation.estimatedMinutes} min
          <span aria-hidden className="mx-1.5">
            ·
          </span>
          <span className="sr-only">, </span>
          {steps} {steps === 1 ? "step" : "steps"}
          {reason.kind === "related" && (
            <span className="hidden sm:inline">
              <span aria-hidden className="mx-1.5">
                ·
              </span>
              {describeReason(reason)}
            </span>
          )}
        </p>
      </StudyTitle>
      <ButtonLink href={studyInvestigationHref(investigation.id)} variant="secondary" className="mt-4 w-full">
        Start this investigation
        <ArrowRight aria-hidden />
      </ButtonLink>
    </div>
  );
}

function BrowseStudy({ hasInvestigations }: { hasInvestigations: boolean }) {
  if (hasInvestigations) {
    return (
      <div className="motion-reveal">
        <p className="kicker text-muted">Investigate</p>
        <h2 className="mt-0.5 font-serif text-xl leading-snug font-medium text-fg">Find your next question</h2>
        <p className="mt-1 text-[0.9375rem] leading-relaxed text-muted">Study one again at another level, or find a new question.</p>
        <ButtonLink href={investigateHref()} variant="secondary" className="mt-4 w-full">
          Browse investigations
          <ArrowRight aria-hidden />
        </ButtonLink>
      </div>
    );
  }
  // Guided investigations aren't published yet: offer Personal Study instead.
  return (
    <div className="motion-reveal">
      <p className="kicker text-muted">Personal Study</p>
      <h2 className="mt-0.5 font-serif text-xl leading-snug font-medium text-fg">Pick a passage</h2>
      <p className="mt-1 text-[0.9375rem] leading-relaxed text-muted">Read it, highlight what stands out, and save it.</p>
      <ButtonLink href={personalStudyHref()} variant="secondary" className="mt-4 w-full">
        Start Personal Study
        <ArrowRight aria-hidden />
      </ButtonLink>
      <Link href="/questions" className="mt-2 flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-accent hover:text-accent-strong">
        <BookOpen aria-hidden className="size-4" />
        Browse the Question Bank
      </Link>
    </div>
  );
}
