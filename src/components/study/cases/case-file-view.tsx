"use client";

/**
 * A case file (4.4): the case board, then one piece at a time. The board pins the question above its evidence:
 * each passage is a slip you open, read, and mark (supports / doesn't say / contradicts). Once every passage is
 * marked, Put it together opens, then Your conclusion. The conclusion ends on a Discovery Card, made
 * automatically, like a finished investigation's.
 *
 * Nothing is scored: the board shows only what's marked. Progress is saved in one Exploration (case-files.ts).
 */
import { ArrowRight, Check, ChevronLeft, ChevronRight, CircleDashed, Lock, SkipForward } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ActivityRenderer } from "@/components/study/activities/activity-renderer";
import type { ActivityResult, ActivityState } from "@/components/study/activities/types";
import { WriteInJournal } from "@/components/study/journal/write-in-journal";
import { SaveStatusText, StorageNotice } from "@/components/study/player/save-status";
import { ProvenanceLabel } from "@/components/study/shared/provenance";
import { SourceCard } from "@/components/study/shared/source-card";
import { useFocusMode } from "@/components/layout/focus-mode";
import { BackLink } from "@/components/ui/back-link";
import { Button } from "@/components/ui/button";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import {
  canConnect,
  caseDiscoveryCard,
  caseExplorationId,
  caseProgress,
  findCaseCard,
  newCaseExploration,
} from "@/domain/study/case-files";
import type { Activity, CaseFile, Source } from "@/domain/study/content-schema";
import { activityStates, withActivityState, type StoredActivityState } from "@/domain/study/explorer";
import type { Exploration } from "@/domain/study/user-data";
import type { NodeRef } from "@/domain/study/vocabulary";
import { cn } from "@/lib/cn";
import { createId } from "@/lib/ids";
import { caseFilesHref, notebookHref } from "@/lib/routes";
import { getStudyRepository } from "@/persistence/client";
import { toStorageError } from "@/persistence/storage-errors";
import { useDiscoveryCards } from "@/persistence/study-hooks";
import { useExplorationRecord } from "../shared/use-exploration-record";

export interface CaseFileViewProps {
  caseFile: CaseFile;
  /** Labels for the case's concepts, for its Discovery Card. */
  conceptLabels: Record<string, string>;
  /** "About 15 min" */
  minutes: number;
}

type Piece = { kind: "evidence"; index: number } | { kind: "connect" } | { kind: "conclusion" };

/** "Evidence 1", the way the board numbers the passages. */
const evidenceLabel = (index: number) => `Evidence ${index + 1}`;

export function CaseFileView({ caseFile, conceptLabels, minutes }: CaseFileViewProps) {
  const record = useExplorationRecord(caseExplorationId(caseFile.id));
  const cards = useDiscoveryCards();
  const [open, setOpen] = useState<Piece | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const boardRef = useRef<HTMLHeadingElement>(null);
  useFocusMode(open !== null);

  const sources: Record<string, Source> = Object.fromEntries(caseFile.sources.map((source) => [source.id, source]));
  const exploration = record.exploration;
  const progress = caseProgress(caseFile, exploration);
  const states = activityStates(exploration);
  const card = cards.status === "ready" ? findCaseCard(cards.value.records, caseFile.id) : undefined;

  // Opening a piece (or going back to the board) starts at the top of the page.
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (open === null) boardRef.current?.focus({ preventScroll: true });
  }, [open]);

  // A finished case always has its card: if it's missing (the save failed, the tab closed first, or the card was
  // deleted), it's made again once the cards have loaded.
  const making = useRef(false);
  const missingCard = record.ready && progress.concluded && cards.status === "ready" && !card;

  if (!record.ready && !record.loadError) return <CaseFileLoading />;

  const change = (next: (current: Exploration, now: string) => Exploration, immediate = false) =>
    record.update((current, now) => next(current ?? newCaseExploration(caseFile.id, now), now), { immediate });

  function saveState(activity: Activity, state: ActivityState) {
    // A skipped passage stays skipped while it's tried again, until it's actually finished.
    change((current, now) => {
      const before = activityStates(current)[activity.id] as (StoredActivityState & { skipped?: boolean }) | undefined;
      return withActivityState(current, activity.id, { ...state, skipped: state.completed ? false : !!before?.skipped } as StoredActivityState, now);
    });
  }

  function finished(activity: Activity, result: ActivityResult) {
    if (result.skipped) {
      // Skipped: marked on the board, and open to try again later. It never counts as worked out.
      change(
        (current, now) => ({
          ...withActivityState(current, activity.id, { ...(activityStates(current)[activity.id] ?? {}), attempts: result.attempts, hintsShown: result.hintsShown, revealed: false, completed: false, skipped: true } as StoredActivityState, now),
          completedActivities: [...new Set([...current.completedActivities, activity.id])],
        }),
        true,
      );
      return;
    }
    change((current, now) => withActivityState(current, activity.id, { ...(activityStates(current)[activity.id] ?? {}), completed: true, revealed: result.revealed, attempts: result.attempts, hintsShown: result.hintsShown, response: result.response } as StoredActivityState, now), true);
    if (activity.id === caseFile.conclusion.id) void makeCard(!result.revealed);
  }

  async function makeCard(builtByLearner: boolean) {
    if (making.current) return;
    making.current = true;
    try {
      await record.flush();
      const repository = getStudyRepository();
      if (await repository.findDiscoveryByOrigin("case-file", caseFile.id)) return;
      const evidenceSources = caseFile.evidence.map((item) => sources[item.sourceId]).filter((source): source is Source => !!source);
      await repository.discoveries.put(
        caseDiscoveryCard({
          caseFile,
          sources: evidenceSources,
          labelFor: (ref: NodeRef) => conceptLabels[ref.replace(/^concept:/, "")] ?? ref,
          demonstrated: builtByLearner,
          id: createId(),
          now: new Date(),
        }),
      );
    } catch (error) {
      setCardError(toStorageError(error).message);
    } finally {
      making.current = false;
    }
  }

  const storage = (
    <>
      {record.loadError && <StorageNotice message={record.loadError} onRetry={record.reload} />}
      {record.status.state === "error" && <StorageNotice message={record.status.message} onRetry={record.retry} />}
    </>
  );

  if (open) {
    const activity = open.kind === "evidence" ? caseFile.evidence[open.index].activity : open.kind === "connect" ? caseFile.connect : caseFile.conclusion;
    const evidence = open.kind === "evidence" ? caseFile.evidence[open.index] : null;
    const done = exploration?.completedActivities.includes(activity.id) ?? false;
    const next = nextPiece(caseFile, open, progress);
    return (
      <div className="flex flex-col gap-6">
        <div className="sticky top-0 z-20 -mx-5 flex min-h-12 items-center justify-between gap-3 border-b border-line bg-canvas/95 px-3 sm:-mx-6 sm:px-4">
          <button
            type="button"
            onClick={() => setOpen(null)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-base font-semibold text-accent hover:bg-accent-soft"
          >
            <ChevronLeft aria-hidden className="size-5" />
            Case board
          </button>
          <SaveStatusText status={record.status} />
        </div>
        {storage}
        <header className="flex flex-col gap-1">
          <p className="kicker text-muted">
            {evidence ? `${evidenceLabel(open.kind === "evidence" ? open.index : 0)} · ${sources[evidence.sourceId]?.label ?? ""}` : open.kind === "connect" ? "Put it together" : "Your conclusion"}
          </p>
          <h1 className="font-serif text-2xl leading-tight font-medium text-fg">{evidence ? evidence.title : caseFile.question}</h1>
        </header>
        <ActivityRenderer
          key={activity.id}
          activity={activity}
          sources={sources}
          initialState={states[activity.id]}
          onStateChange={(state) => saveState(activity, state)}
          onComplete={(result) => finished(activity, result)}
          allowSkip={open.kind !== "conclusion"}
          hideTypeLabel
          evidenceElsewhere
          passage={
            evidence && sources[evidence.sourceId] ? (
              <SourceCard source={sources[evidence.sourceId]} headingLevel="h3" />
            ) : (
              // Put it together and the conclusion: every passage, already read, a tap away.
              <div className="flex flex-col gap-2">
                {caseFile.evidence.map((item) => sources[item.sourceId] && <SourceCard key={item.id} source={sources[item.sourceId]} collapsibleText headingLevel="h3" />)}
              </div>
            )
          }
        />
        {done && open.kind !== "conclusion" && (
          <div className="flex flex-wrap gap-3 border-t border-line pt-6">
            {next ? (
              <Button size="lg" onClick={() => setOpen(next)}>
                {next.kind === "evidence" ? evidenceLabel(next.index) : next.kind === "connect" ? "Put it together" : "Your conclusion"}
                <ArrowRight aria-hidden />
              </Button>
            ) : null}
            <Button variant={next ? "ghost" : "primary"} size="lg" onClick={() => setOpen(null)}>
              Back to the case board
            </Button>
          </div>
        )}
        {done && open.kind === "conclusion" && (
          <Button size="lg" className="self-start" onClick={() => setOpen(null)}>
            See what you found
            <ArrowRight aria-hidden />
          </Button>
        )}
      </div>
    );
  }

  const allMarked = canConnect(progress, caseFile.evidence.length);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <BackLink href={caseFilesHref()}>Case files</BackLink>
        {storage}
        <header className="flex flex-col gap-2">
          <p className="kicker text-muted">
            Case file · {caseFile.evidence.length} passages · About {minutes} min
          </p>
          <h1 ref={boardRef} tabIndex={-1} className="text-title text-fg outline-none">
            {caseFile.question}
          </h1>
          <p className="max-w-[38em] text-base leading-relaxed text-muted">{caseFile.hook}</p>
        </header>
      </div>

      {missingCard && <WhenMounted run={() => void makeCard(!states[caseFile.conclusion.id]?.revealed)} />}
      {progress.concluded ? (
        <CaseFound caseFile={caseFile} cardId={card?.id} cardError={cardError} />
      ) : (
        <p className="-mt-4 max-w-[38em] text-base text-fg">{caseFile.briefing}</p>
      )}

      <section aria-labelledby="board-heading" className="flex flex-col gap-3">
        <h2 id="board-heading" className="text-heading text-fg">
          The evidence
        </h2>
        {/* The board: a plain list between hairlines, each piece one tappable row with a status line. */}
        <ol className="flex flex-col divide-y divide-line border-y border-line">
          {caseFile.evidence.map((item, index) => {
            const state = states[item.activity.id] as (ActivityState & { skipped?: boolean }) | undefined;
            const marked = progress.marked.includes(item.id);
            const status = !marked ? (progress.next === item.id ? "next" : "unread") : state?.skipped ? "skipped" : state?.revealed ? "shown" : "marked";
            return (
              <li key={item.id}>
                <Slip
                  onOpen={() => setOpen({ kind: "evidence", index })}
                  kicker={`${evidenceLabel(index)} · ${sources[item.sourceId]?.label ?? ""}`}
                  title={item.title}
                  status={status}
                />
              </li>
            );
          })}
          <li>
            <Slip
              onOpen={() => setOpen({ kind: "connect" })}
              kicker="Put it together"
              title="Match each finding with its passage"
              status={!allMarked ? "locked" : progress.connected ? (states[caseFile.connect.id]?.revealed ? "shown" : (states[caseFile.connect.id] as { skipped?: boolean } | undefined)?.skipped ? "skipped" : "marked") : "next"}
              lockedNote="Mark every passage first"
            />
          </li>
          <li>
            <Slip
              onOpen={() => setOpen({ kind: "conclusion" })}
              kicker="Your conclusion"
              title="Build the answer the evidence supports"
              status={!progress.connected ? "locked" : progress.concluded ? (states[caseFile.conclusion.id]?.revealed ? "shown" : "marked") : "next"}
              lockedNote="Put it together first"
            />
          </li>
        </ol>
      </section>
    </div>
  );
}

/** Runs `run` once, when it's first shown (making a finished case's missing card). */
function WhenMounted({ run }: { run: () => void }) {
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    run();
  }, [run]);
  return null;
}

/** The piece after this one: the next unmarked passage, then Put it together, then the conclusion. */
function nextPiece(caseFile: CaseFile, current: Piece, progress: ReturnType<typeof caseProgress>): Piece | null {
  if (current.kind === "conclusion") return null;
  if (current.kind === "connect") return { kind: "conclusion" };
  const unmarked = caseFile.evidence.findIndex((item) => !progress.marked.includes(item.id));
  if (unmarked >= 0) return { kind: "evidence", index: unmarked };
  return progress.connected ? (progress.concluded ? null : { kind: "conclusion" }) : { kind: "connect" };
}

type SlipStatus = "unread" | "next" | "marked" | "shown" | "skipped" | "locked";

const STATUS_TEXT: Record<SlipStatus, string> = {
  unread: "Not read yet",
  next: "Start here",
  marked: "Marked",
  shown: "Answer shown",
  skipped: "Skipped",
  locked: "",
};

function Slip({ onOpen, kicker, title, status, lockedNote }: { onOpen: () => void; kicker: string; title: string; status: SlipStatus; lockedNote?: string }) {
  const locked = status === "locked";
  const Icon = locked ? Lock : status === "marked" || status === "shown" ? Check : status === "skipped" ? SkipForward : CircleDashed;
  return (
    // aria-disabled, not disabled: a locked slip stays focusable, so keyboard and screen-reader users hear why.
    <button
      type="button"
      onClick={() => !locked && onOpen()}
      aria-disabled={locked || undefined}
      data-slip-status={status}
      className={cn(
        "group flex w-full items-start gap-3 rounded-lg py-4 text-left transition-colors sm:px-2",
        locked ? "cursor-not-allowed" : "hover:bg-surface-raised",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="kicker text-muted">{kicker}</span>
      <span className={cn("font-serif text-lg leading-snug", locked ? "text-muted" : "text-fg")}>{title}</span>
      <span className={cn("inline-flex items-center gap-1.5 text-sm", status === "next" ? "font-semibold text-accent" : "text-muted")}>
        <Icon aria-hidden className={cn("size-4", (status === "marked" || status === "shown") && "text-green")} />
        {locked ? lockedNote : STATUS_TEXT[status]}
      </span>
      </span>
      {!locked && <ChevronRight aria-hidden className="mt-1 size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />}
    </button>
  );
}

/** The end of the case: the answer the evidence supports, why it matters, and the Discovery Card. */
function CaseFound({ caseFile, cardId, cardError }: { caseFile: CaseFile; cardId?: string; cardError: string | null }) {
  return (
    <section aria-labelledby="found-heading" className="flex flex-col gap-5 border-y border-line py-6">
      <div className="flex flex-col gap-2">
        <h2 id="found-heading" className="kicker text-muted">
          What the evidence shows
        </h2>
        <p className="max-w-[36em] font-serif text-xl leading-relaxed text-fg">{caseFile.conclusion.statement}</p>
      </div>
      <ul className="flex max-w-[38em] list-disc flex-col gap-1.5 pl-5 text-base text-fg">
        {caseFile.discovery.keyIdeas.map((idea) => (
          <li key={idea}>{idea}</li>
        ))}
      </ul>
      <div className="flex max-w-[38em] flex-col gap-1.5">
        <h3 className="text-base font-semibold text-fg">Pointing to Him</h3>
        <p className="text-base leading-relaxed text-fg">{caseFile.discovery.christConnection}</p>
        <ProvenanceLabel provenance="suggested" />
      </div>
      {caseFile.discovery.openQuestions.length > 0 && (
        <div className="flex max-w-[38em] flex-col gap-1.5">
          <h3 className="text-base font-semibold text-fg">Still open</h3>
          <ul className="flex flex-col gap-1 text-base text-muted">
            {caseFile.discovery.openQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {cardId ? (
          <p className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-sm text-fg">
            <Check aria-hidden className="size-4 text-green" />
            Saved as a Discovery Card.
            <Link href={notebookHref(cardId)} className="font-semibold text-accent hover:text-accent-strong hover:underline">
              Open in Notebook
            </Link>
          </p>
        ) : cardError ? (
          <p role="alert" className="text-sm text-danger">
            The Discovery Card couldn’t be saved. {cardError}
          </p>
        ) : null}
        {cardId && <WriteInJournal link={{ kind: "card", contentId: cardId, label: caseFile.title }} />}
      </div>
    </section>
  );
}

export function CaseFileLoading() {
  return (
    <div role="status" aria-label="Loading the case file" className="flex flex-col gap-4">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-9 w-3/4" />
      <SkeletonText lines={3} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    </div>
  );
}
