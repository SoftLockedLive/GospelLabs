"use client";

/**
 * After a puzzle: what you did (clue dots or the guess grid), the answer, the
 * verses in the app with the Church link, one short paragraph on why it
 * matters, an optional question to think about, "Save as a Discovery Card",
 * and one short step to keep going.
 */
import { BookmarkPlus, Check, ChevronRight, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ProvenanceLabel } from "@/components/study/shared/provenance";
import { SourceCard } from "@/components/study/shared/source-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { findDailyCard, puzzleAnswerLabel, referenceSources, type PuzzleCardOrigin } from "@/domain/daily/card";
import type { DateKey } from "@/domain/daily/date";
import type { StepSummary } from "@/domain/daily/keep-going";
import type { DailyResult } from "@/domain/daily/results";
import type { Puzzle } from "@/domain/daily/schema";
import { shareText } from "@/domain/daily/share";
import type { Milestone } from "@/domain/daily/streak";
import { decodeMarks } from "@/domain/daily/verse-wordle";
import { connectHref, dailyHistoryHref, explorerHref, notebookHref } from "@/lib/routes";
import { useDiscoveryCards } from "@/persistence/study-hooks";
import { toStorageError } from "@/persistence/storage-errors";
import { saveDailyCard } from "./daily-storage";
import { ClueDots, GuessGrid } from "./marks";
import { InstallHint, MilestoneNote, StreakLine } from "./streak";

/** What the result screen shows of how it went: the stored result, or a practice run's. */
export type ResultDetail = Pick<DailyResult, "outcome" | "cluesUsed" | "clueCount" | "guesses" | "marks">;

interface ResultViewProps {
  puzzle: Puzzle;
  detail: ResultDetail;
  number: number | null;
  /**
   * today: the day's own result (shareable, with the streak); practice: a past puzzle played again; pack: a
   * puzzle from a puzzle pack (4.4), never shared and never part of the streak.
   */
  mode: "today" | "practice" | "pack";
  today: DateKey;
  results: readonly DailyResult[];
  showStreak: boolean;
  milestone: Milestone | null;
  next?: StepSummary;
  onPlayAgain?: () => void;
  /** Pack mode: the next puzzle in the pack, or the way back to it. Shown in place of Past puzzles. */
  packLinks?: readonly { href: string; label: string; primary?: boolean }[];
}

export function ResultView({ puzzle, detail, number, mode, today, results, showStreak, milestone, next, onPlayAgain, packLinks }: ResultViewProps) {
  const solved = detail.outcome === "solved";
  const answer = puzzleAnswerLabel(puzzle);
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="result-heading" className="flex flex-col gap-4">
        <p className="kicker text-muted">{mode === "practice" ? "Practice" : solved ? "You found it" : "Here’s the answer"}</p>
        <h2 id="result-heading" className="motion-success font-serif text-[1.75rem] leading-tight font-medium text-fg sm:text-3xl">
          {puzzle.type === "verse-wordle" ? <span className="uppercase tracking-wide">{puzzle.answer.word}</span> : answer}
        </h2>
        {puzzle.type === "verse-wordle" && <p className="scripture-caps text-muted">{answer}</p>}
        <ResultMarks puzzle={puzzle} detail={detail} />
        {mode === "today" && showStreak && <StreakLine results={results} today={today} />}
        {mode === "today" && showStreak && milestone && <MilestoneNote milestone={milestone} />}
      </section>

      <section aria-label="The verses" className="flex flex-col gap-3">
        {referenceSources(puzzle).map((source) => (
          <SourceCard key={source.id} source={source} highlight={puzzle.type === "verse-wordle" && source.id === puzzle.content.sourceId ? [puzzle.content.verse] : undefined} />
        ))}
      </section>

      <section aria-labelledby="why-heading" className="flex flex-col gap-2">
        <h2 id="why-heading" className="text-heading text-fg">
          Why it matters
        </h2>
        <p className="max-w-[38em] text-base leading-relaxed text-fg">
          {puzzle.context} {puzzle.explanation}
        </p>
        <ProvenanceLabel provenance="suggested" />
      </section>

      {puzzle.reflection && (
        <section aria-labelledby="think-heading" className="flex flex-col gap-2 border-t border-line pt-6">
          <h2 id="think-heading" className="kicker text-muted">
            Something to think about
          </h2>
          <p className="font-serif text-lg leading-relaxed text-fg">{puzzle.reflection}</p>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SaveCard puzzle={puzzle} origin={mode === "pack" ? "pack-puzzle" : "daily"} />
        {mode === "today" && <ShareResult puzzle={puzzle} detail={detail} number={number} date={today} />}
        {onPlayAgain && (
          <Button variant="ghost" onClick={onPlayAgain}>
            Play it again
          </Button>
        )}
      </div>

      {next && (
        <section aria-labelledby="next-heading" className="flex flex-col gap-3">
          <h2 id="next-heading" className="text-heading text-fg">
            Keep going
          </h2>
          <Link
            href={next.kind === "passage" ? explorerHref(next.id) : connectHref(next.id)}
            className="group flex min-h-16 items-center gap-4 rounded-xl border border-line bg-surface p-4 hover:bg-surface-raised"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-fg">{next.title}</span>
              <span className="block text-sm text-muted">
                {next.kind === "passage" ? "Scripture Explorer" : "Connect with Christ"}
                {next.reference && ` · ${next.reference}`}
              </span>
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        </section>
      )}

      {mode === "today" && showStreak && <InstallHint />}

      {packLinks ? (
        <div className="flex flex-wrap items-center gap-3">
          {packLinks.map((link) => (
            <ButtonLink key={link.href} href={link.href} variant={link.primary ? "primary" : "link"} className={link.primary ? undefined : "px-0"}>
              {link.label}
            </ButtonLink>
          ))}
        </div>
      ) : (
        <Link href={dailyHistoryHref()} className="inline-flex min-h-11 w-fit items-center text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
          Past puzzles
        </Link>
      )}
    </div>
  );
}

function ResultMarks({ puzzle, detail }: { puzzle: Puzzle; detail: ResultDetail }) {
  if (puzzle.type === "who-am-i" && detail.cluesUsed && detail.clueCount) {
    const label =
      detail.outcome === "solved"
        ? `Found with ${detail.cluesUsed} of ${detail.clueCount} clues`
        : `Answer shown after ${detail.cluesUsed} of ${detail.clueCount} clues`;
    return <ClueDots used={detail.cluesUsed} total={detail.clueCount} label={label} />;
  }
  if (puzzle.type === "verse-wordle" && detail.guesses?.length) {
    return (
      <GuessGrid
        size="sm"
        rows={detail.guesses.length}
        label="Your guesses"
        guesses={detail.guesses.map((guess, i) => ({ guess, marks: decodeMarks(detail.marks?.[i] ?? "aaaaa") }))}
      />
    );
  }
  return null;
}

function SaveCard({ puzzle, origin }: { puzzle: Puzzle; origin: PuzzleCardOrigin }) {
  const cards = useDiscoveryCards();
  const [state, setState] = useState<{ kind: "idle" | "saving" } | { kind: "error"; message: string }>({ kind: "idle" });
  const saved = cards.status === "ready" ? findDailyCard(cards.value.records, puzzle.id, origin) : undefined;
  if (saved) {
    return (
      <p className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-sm text-fg">
        <Check aria-hidden className="size-4 text-green" />
        Saved as a Discovery Card.
        <Link href={notebookHref(saved.id)} className="font-semibold text-accent hover:text-accent-strong hover:underline">
          Open in Notebook
        </Link>
      </p>
    );
  }
  return (
    <>
      <Button
        variant="secondary"
        disabled={cards.status !== "ready" || state.kind === "saving"}
        onClick={() => {
          setState({ kind: "saving" });
          saveDailyCard(puzzle, origin).then(
            () => setState({ kind: "idle" }),
            (error: unknown) => setState({ kind: "error", message: toStorageError(error).message }),
          );
        }}
      >
        <BookmarkPlus aria-hidden />
        Save as a Discovery Card
      </Button>
      {state.kind === "error" && (
        <p role="alert" className="w-full text-sm text-danger">
          This couldn’t be saved. {state.message}
        </p>
      )}
    </>
  );
}

function ShareResult({ puzzle, detail, number, date }: { puzzle: Puzzle; detail: ResultDetail; number: number | null; date: DateKey }) {
  const [status, setStatus] = useState("");
  async function share() {
    const text = shareText({
      type: puzzle.type,
      date,
      number,
      outcome: detail.outcome,
      cluesUsed: detail.cluesUsed,
      clueCount: detail.clueCount,
      marks: detail.marks,
      url: `${window.location.origin}/daily`,
    });
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied. Paste it anywhere.");
    } catch {
      setStatus("Sharing isn’t available in this browser.");
    }
  }
  return (
    <>
      <Button variant="secondary" onClick={share}>
        <Share2 aria-hidden />
        Share
      </Button>
      <p aria-live="polite" className="text-sm text-muted">
        {status}
      </p>
    </>
  );
}

