"use client";

/**
 * After a puzzle: what you did (clue or tap dots, the guess grid, or the
 * mistake marks), the answer, the verses in the app with the Church link (for
 * Groups of three, each group with its verse), one short paragraph on why it
 * matters, an optional question to think about, "Save as a Discovery Card",
 * and one short step to keep going.
 */
import { BookmarkPlus, Check, ChevronRight, Share2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ProvenanceLabel } from "@/components/study/shared/provenance";
import { SourceCard } from "@/components/study/shared/source-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { findDailyCard, oneVerseReference, puzzleAnswerLabel, referenceSources, type PuzzleCardOrigin } from "@/domain/daily/card";
import { addDays, type DateKey } from "@/domain/daily/date";
import type { StepSummary } from "@/domain/daily/keep-going";
import { MAX_MISTAKES } from "@/domain/daily/connections";
import type { DailyResult, ResultDetail } from "@/domain/daily/results";
import type { Puzzle } from "@/domain/daily/schema";
import { shareText } from "@/domain/daily/share";
import { currentStreak, dates, type Milestone } from "@/domain/daily/streak";
import { answerPhrase } from "@/domain/daily/verse-detective";
import { decodeMarks } from "@/domain/daily/verse-wordle";
import { cn } from "@/lib/cn";
import { connectHref, dailyHistoryHref, explorerHref, notebookHref, puzzlesHref } from "@/lib/routes";
import { useDiscoveryCards } from "@/persistence/study-hooks";
import { toStorageError } from "@/persistence/storage-errors";
import { saveDailyCard } from "./daily-storage";
import { ClueDots, GuessGrid, MistakeMarks } from "./marks";
import { InstallHint, MilestoneNote, StreakLine } from "./streak";

/** What the result screen shows of how it went: the stored result, or a practice run's (domain/daily/results.ts). */
export type { ResultDetail };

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
  /** True when the result appears because a game just ended: focus moves to the answer's heading. */
  focusHeading?: boolean;
  /** Pack mode: the next puzzle in the pack, or the way back to it. Shown in place of Past puzzles. */
  packLinks?: readonly { href: string; label: string; primary?: boolean }[];
}

export function ResultView({ puzzle, detail, number, mode, today, results, showStreak, milestone, next, onPlayAgain, packLinks, focusHeading = false }: ResultViewProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusHeading) heading.current?.focus({ preventScroll: false });
  }, [focusHeading]);
  const solved = detail.outcome === "solved";
  const answer = puzzleAnswerLabel(puzzle);
  const primary = packLinks?.find((link) => link.primary);
  const otherLinks = packLinks?.filter((link) => !link.primary);
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="result-heading" className="flex flex-col gap-4">
        <p className="kicker text-muted">{mode === "practice" ? "Practice" : solved ? "You found it" : "Here’s the answer"}</p>
        <h2 id="result-heading" ref={heading} tabIndex={-1} className="motion-success outline-none font-serif text-[2.25rem] leading-[2.625rem] font-medium tracking-[-0.01em] text-balance text-fg">
          {puzzle.type === "verse-wordle" ? (
            <span className="uppercase tracking-wide">{puzzle.answer.word}</span>
          ) : puzzle.type === "verse-detective" ? (
            `“${answerPhrase(puzzle).phrase}”`
          ) : puzzle.type === "connections" ? (
            "The three groups"
          ) : (
            answer
          )}
        </h2>
        {(puzzle.type === "verse-wordle" || puzzle.type === "verse-detective") && <p className="scripture-caps text-muted">{answer}</p>}
        <ResultMarks puzzle={puzzle} detail={detail} />
        {mode === "today" && showStreak && <StreakHero results={results} today={today} />}
        {mode === "today" && showStreak && milestone && <MilestoneNote milestone={milestone} />}
      </section>

      {/* The next step first: what to do now, then the verses and why they matter. */}
      <div className="flex flex-wrap items-center gap-3">
        {primary ? (
          <ButtonLink href={primary.href}>{primary.label}</ButtonLink>
        ) : mode === "today" ? (
          <ButtonLink href={puzzlesHref()}>More puzzles</ButtonLink>
        ) : null}
        {mode === "today" && <ShareResult puzzle={puzzle} detail={detail} number={number} date={today} />}
        <SaveCard puzzle={puzzle} origin={mode === "pack" ? "pack-puzzle" : "daily"} />
      </div>

      {puzzle.type === "connections" ? <GroupsAnswer puzzle={puzzle} detail={detail} /> : <AnswerVerses puzzle={puzzle} />}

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

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {onPlayAgain && (
          <Button variant="ghost" className="px-0" onClick={onPlayAgain}>
            Play it again
          </Button>
        )}
        {otherLinks ? (
          otherLinks.map((link) => (
            <Link key={link.href} href={link.href} className="inline-flex min-h-11 w-fit items-center text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
              {link.label}
            </Link>
          ))
        ) : (
          <Link href={dailyHistoryHref()} className="inline-flex min-h-11 w-fit items-center text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
            Past puzzles
          </Link>
        )}
      </div>
    </div>
  );
}


/** The verse the answer is in, by itself, or the first reference; then "Show all verses" for the rest of the passage. */
function AnswerVerses({ puzzle }: { puzzle: Puzzle }) {
  const [all, setAll] = useState(false);
  const sources = referenceSources(puzzle);
  const verse = puzzle.type === "verse-wordle" ? puzzle.content.verse : puzzle.type === "verse-detective" ? answerPhrase(puzzle).verse : undefined;
  const key = puzzle.type === "verse-wordle" || puzzle.type === "verse-detective" ? puzzle.content.sourceId : sources[0]?.id;
  const main = sources.find((source) => source.id === key) ?? sources[0];
  if (!main) return null;
  const alone =
    verse !== undefined && (main.verses?.length ?? 0) > 1
      ? { ...main, label: oneVerseReference(main.label, verse) ?? main.label, verses: main.verses!.filter((item) => item.number === verse) }
      : main;
  const more = alone !== main || sources.length > 1;
  return (
    <section aria-label="The verses" className="flex flex-col gap-3">
      {all ? (
        sources.map((source) => <SourceCard key={source.id} source={source} highlight={highlightFor(puzzle, source.id)} />)
      ) : (
        <SourceCard source={alone} highlight={verse !== undefined ? [verse] : undefined} />
      )}
      {more && (
        <Button variant="link" className="self-start px-0" aria-expanded={all} onClick={() => setAll((current) => !current)}>
          {all ? "Show fewer verses" : "Show all verses"}
        </Button>
      )}
    </section>
  );
}

/** The streak as the result's second hero: the number, big, and the last seven days as pips (played filled). */
function StreakHero({ results, today }: { results: readonly DailyResult[]; today: DateKey }) {
  const { days } = currentStreak(dates(results), today);
  if (days === 0) return <StreakLine results={results} today={today} />;
  const played = new Set(dates(results));
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const count = week.filter((day) => played.has(day)).length;
  return (
    <div data-daily-streak className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <p className="flex items-baseline gap-2 text-fg">
        <span className="font-serif text-[2.5rem] leading-none font-medium tabular-nums">{days}</span>{" "}
        <span className="text-base font-semibold">day streak</span>
      </p>
      <span role="img" aria-label={`Played ${count} of the last 7 days`} className="inline-flex items-center gap-1.5">
        {week.map((day, index) => (
          <span
            key={day}
            aria-hidden
            style={{ "--motion-index": index } as React.CSSProperties}
            className={cn("motion-reveal size-3 rounded-full border-2", played.has(day) ? "border-fg bg-fg" : "border-line-strong", day === today && "size-3.5")}
          />
        ))}
      </span>
    </div>
  );
}

/** The verse the answer is in, marked like a highlighter. */
function highlightFor(puzzle: Puzzle, sourceId: string): number[] | undefined {
  if (puzzle.type === "verse-wordle" && sourceId === puzzle.content.sourceId) return [puzzle.content.verse];
  if (puzzle.type === "verse-detective" && sourceId === puzzle.content.sourceId) return [answerPhrase(puzzle).verse];
  return undefined;
}

/** Groups of three: each group, its tiles, and its verse; then any other reference. */
function GroupsAnswer({ puzzle, detail }: { puzzle: Extract<Puzzle, { type: "connections" }>; detail: ResultDetail }) {
  // After "Show me the answer" (or the last mistake), the groups the learner didn't find say they were shown.
  const found = new Set(detail.found ?? []);
  const shownTag = (id: string) => detail.outcome === "revealed" && detail.found !== undefined && !found.has(id);
  const groups = [...puzzle.answer.groups].sort((a, b) => Number(shownTag(a.id)) - Number(shownTag(b.id)));
  const groupSources = new Set(puzzle.answer.groups.map((group) => group.sourceId));
  const sources = new Map(puzzle.sources.map((source) => [source.id, source]));
  const others = referenceSources(puzzle).filter((source) => !groupSources.has(source.id));
  return (
    <section aria-label="The groups and their verses" className="flex flex-col gap-5">
      {groups.map((group) => {
        const source = sources.get(group.sourceId);
        const words = group.tileIds.map((id) => puzzle.content.tiles.find((tile) => tile.id === id)?.text ?? "");
        return (
          <div key={group.id} className="flex flex-col gap-2">
            <h3 className="font-semibold text-fg">
              {group.label}
              {shownTag(group.id) && <span className="ml-2 inline-flex items-center rounded-full border border-line-strong px-2 align-[0.1em] text-xs font-semibold text-muted">Shown</span>}
              <span className="block font-normal text-muted">{words.join(" · ")}</span>
            </h3>
            {source && <SourceCard source={source} />}
          </div>
        );
      })}
      {others.map((source) => (
        <SourceCard key={source.id} source={source} />
      ))}
    </section>
  );
}

function ResultMarks({ puzzle, detail }: { puzzle: Puzzle; detail: ResultDetail }) {
  if (puzzle.type === "verse-detective" && detail.tapsUsed !== undefined && detail.phraseCount) {
    const taps = `${detail.tapsUsed} of ${detail.phraseCount} taps`;
    const label = detail.outcome === "solved" ? `Found with ${taps}` : `Answer shown after ${taps}`;
    return <ClueDots size="lg" used={detail.tapsUsed} total={detail.phraseCount} label={label} />;
  }
  if (puzzle.type === "connections" && detail.mistakes !== undefined) {
    const made = detail.mistakes === 0 ? "no mistakes" : detail.mistakes === 1 ? "1 mistake" : `${detail.mistakes} mistakes`;
    const label = detail.outcome === "solved" ? `Found all three groups with ${made}` : `Answer shown after ${made}`;
    return <MistakeMarks size="lg" used={detail.mistakes} total={MAX_MISTAKES} label={label} />;
  }
  if (puzzle.type === "who-am-i" && detail.cluesUsed && detail.clueCount) {
    const label =
      detail.outcome === "solved"
        ? `Found with ${detail.cluesUsed} of ${detail.clueCount} clues`
        : `Answer shown after ${detail.cluesUsed} of ${detail.clueCount} clues`;
    return <ClueDots size="lg" used={detail.cluesUsed} total={detail.clueCount} label={label} />;
  }
  if (puzzle.type === "verse-wordle" && detail.guesses?.length) {
    return (
      <GuessGrid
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
      tapsUsed: detail.tapsUsed,
      phraseCount: detail.phraseCount,
      tries: detail.tries,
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

