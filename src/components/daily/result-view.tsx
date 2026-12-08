"use client";

/**
 * After a puzzle: the answer, how it went (the guess grid for the missing
 * word, otherwise in words: "Solved with 2 clues"), the verses in the app with the Church link (for
 * Groups of three, each group with its verse), one short paragraph on why it
 * matters, an optional question to think about, "Save as a Discovery Card",
 * and one short step to keep going. Today's result leads on to a Connect moment (4.8: one path, puzzle then moment,
 * which ends back Home): the one the puzzle is paired with, else today's, and can be shared as text or as a story image.
 */
import { ArrowRight, BookmarkPlus, Check, ChevronRight, Eye, Flame, ImageDown, LoaderCircle, Share2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ProvenanceLabel } from "@/components/study/shared/provenance";
import { SourceCard } from "@/components/study/shared/source-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { WinMark } from "@/components/ui/win-mark";
import { findDailyCard, oneVerseReference, puzzleAnswerLabel, referenceSources, type PuzzleCardOrigin } from "@/domain/daily/card";
import type { DateKey } from "@/domain/daily/date";
import type { StepSummary } from "@/domain/daily/keep-going";
import type { DailyResult, ResultDetail } from "@/domain/daily/results";
import type { Puzzle } from "@/domain/daily/schema";
import { shareText, type ShareInput } from "@/domain/daily/share";
import { storyCard, storyFileName } from "@/domain/daily/story-image";
import { currentStreak, dates, type Milestone, type PuzzleDays } from "@/domain/daily/streak";
import { answerPhrase } from "@/domain/daily/verse-detective";
import { decodeMarks } from "@/domain/daily/verse-wordle";
import { connectHref, dailyHistoryHref, dailyHref, explorerHref, notebookHref, puzzlesHref, todayMomentHref } from "@/lib/routes";
import { useDiscoveryCards } from "@/persistence/study-hooks";
import { toStorageError } from "@/persistence/storage-errors";
import { saveDailyCard } from "./daily-storage";
import { GuessGrid, resultWords } from "./marks";
import { readPalette, storyBlob } from "./story-image";
import { InstallHint, MilestoneNote, StreakLine, WeekLights } from "./streak";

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
  /** Which days had a puzzle, for the streak (a day without one is never missed). */
  hasPuzzle: PuzzleDays;
  showStreak: boolean;
  milestone: Milestone | null;
  next?: StepSummary;
  onPlayAgain?: () => void;
  /** True when the result appears because a game just ended: focus moves to the answer's heading. */
  focusHeading?: boolean;
  /** Pack mode: the next puzzle in the pack, or the way back to it. Shown in place of Past puzzles. */
  packLinks?: readonly { href: string; label: string; primary?: boolean }[];
}

export function ResultView({ puzzle, detail, number, mode, today, results, hasPuzzle, showStreak, milestone, next, onPlayAgain, packLinks, focusHeading = false }: ResultViewProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusHeading) heading.current?.focus({ preventScroll: false });
  }, [focusHeading]);
  const solved = detail.outcome === "solved";
  const answer = puzzleAnswerLabel(puzzle);
  const primary = packLinks?.find((link) => link.primary);
  const otherLinks = packLinks?.filter((link) => !link.primary);
  return (
    <div data-puzzle-type={puzzle.type} className="flex flex-col gap-8">
      <section aria-labelledby="result-heading" className="flex flex-col gap-4">
        {/* Revealed: no kicker, since the marks below already say "Answer shown…" (persona pass 2026-11-30). Groups of
            three say it in the heading instead. */}
        {(solved || mode === "practice") && (
          <div className="flex items-center gap-3">
            {solved && <WinMark />}
            {(mode === "practice" || (puzzle.type !== "connections" && puzzle.type !== "escape-room")) && (
              <p className={mode === "practice" ? "kicker text-muted" : "text-lg font-semibold text-green"}>{mode === "practice" ? "Practice" : "You found it"}</p>
            )}
          </div>
        )}
        <h2 id="result-heading" ref={heading} tabIndex={-1} className="motion-success outline-none font-serif text-[2.25rem] leading-[2.625rem] font-medium tracking-[-0.01em] text-balance text-fg">
          {puzzle.type === "verse-wordle" ? (
            <span className="relative inline-block px-3 py-1">
              <span className="uppercase tracking-wide">{puzzle.answer.word}</span>
              {solved && <PenCircle />}
            </span>
          ) : puzzle.type === "verse-detective" ? (
            `“${answerPhrase(puzzle).phrase}”`
          ) : puzzle.type === "connections" ? (
            solved ? "You found all three" : "The three groups"
          ) : puzzle.type === "escape-room" ? (
            solved ? "You’re out" : "How the locks open"
          ) : (
            answer
          )}
        </h2>
        {(puzzle.type === "verse-wordle" || puzzle.type === "verse-detective") && <p className="scripture-caps text-muted">{answer}</p>}
        <ResultMarks puzzle={puzzle} detail={detail} />
        {puzzle.type === "verse-wordle" && puzzle.content.connection && (
          <div data-connection className="motion-reveal flex max-w-[34em] flex-col gap-1">
            <h3 className="kicker text-muted">How it points to Jesus</h3>
            <p className="font-serif text-xl leading-relaxed text-fg">{puzzle.content.connection}</p>
          </div>
        )}
        {mode === "today" && showStreak && <StreakHero results={results} today={today} hasPuzzle={hasPuzzle} />}
        {mode === "today" && showStreak && milestone && <MilestoneNote milestone={milestone} />}
      </section>

      {/* The next step first: what to do now, then the verses and why they matter. */}
      <div className="flex flex-wrap items-center gap-3">
        {primary ? (
          <ButtonLink href={primary.href}>{primary.label}</ButtonLink>
        ) : mode === "today" ? (
          <ButtonLink href={todayMomentHref(next?.kind === "connect" ? next.id : undefined)} className="min-w-32 border-b-4 border-accent-strong">
            Next<span className="sr-only">: today’s Connect moment</span>
            <ArrowRight aria-hidden />
          </ButtonLink>
        ) : null}
        {mode === "today" && <ShareResult puzzle={puzzle} detail={detail} number={number} date={today} />}
        {mode === "today" && <ShareImage puzzle={puzzle} detail={detail} number={number} date={today} />}
        <SaveCard puzzle={puzzle} origin={mode === "pack" ? "pack-puzzle" : "daily"} />
      </div>

      {puzzle.type === "connections" ? <GroupsAnswer puzzle={puzzle} detail={detail} /> : <AnswerVerses puzzle={puzzle} />}

      {puzzle.type === "escape-room" && <LocksAnswer puzzle={puzzle} />}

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

      {/* Today, Next already opens the puzzle's paired Connect moment, so it isn't offered twice. */}
      {next && !(mode === "today" && next.kind === "connect") && (
        <section aria-labelledby="next-heading" className="flex flex-col gap-3">
          <h2 id="next-heading" className="text-heading text-fg">
            Keep going
          </h2>
          <Link
            href={next.kind === "passage" ? explorerHref(next.id) : connectHref(next.id)}
            className="group flex min-h-16 items-center gap-4 border-y border-line py-3 hover:bg-surface-raised"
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
          <>
            {mode === "today" && (
              <Link href={puzzlesHref()} className="inline-flex min-h-11 w-fit items-center text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
                More puzzles
              </Link>
            )}
            <Link href={dailyHistoryHref()} className="inline-flex min-h-11 w-fit items-center text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
              Past puzzles
            </Link>
          </>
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

/** The streak as the result's second hero: the number, big, and this week's lights (Sunday to Saturday). */
function StreakHero({ results, today, hasPuzzle }: { results: readonly DailyResult[]; today: DateKey; hasPuzzle: PuzzleDays }) {
  const { days } = currentStreak(dates(results), today, hasPuzzle);
  if (days === 0) return <StreakLine results={results} today={today} hasPuzzle={hasPuzzle} />;
  return (
    <div data-daily-streak className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <p className="flex items-center gap-2 text-fg">
        <Flame aria-hidden className="motion-success size-8 shrink-0 text-puzzle" fill="currentColor" fillOpacity={0.18} strokeWidth={2} />
        <span className="flex items-baseline gap-0.5">
          <span className="font-serif text-[2.75rem] leading-none font-medium tabular-nums">{days}</span>
          <span className="text-base font-semibold">-day streak</span>
        </span>
      </p>
      <WeekLights results={results} today={today} hasPuzzle={hasPuzzle} />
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
              {shownTag(group.id) && <span className="ml-2 font-hand text-sm font-semibold text-muted underline decoration-line-strong decoration-wavy underline-offset-4">Shown</span>}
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

/** Escape room: why each lock opened. */
function LocksAnswer({ puzzle }: { puzzle: Extract<Puzzle, { type: "escape-room" }> }) {
  return (
    <section aria-labelledby="locks-heading" className="flex flex-col gap-2">
      <h2 id="locks-heading" className="text-heading text-fg">
        The locks
      </h2>
      <ol className="flex max-w-[38em] list-decimal flex-col gap-1.5 pl-5 text-base leading-relaxed text-fg">
        {puzzle.content.locks.map((lock) => (
          <li key={lock.id}>{lock.solution}</li>
        ))}
      </ol>
    </section>
  );
}

/** How it went: the guess grid for the missing word (it speaks for itself), otherwise one line of words. */
function ResultMarks({ puzzle, detail }: { puzzle: Puzzle; detail: ResultDetail }) {
  if (puzzle.type === "verse-wordle" && detail.guesses?.length) {
    return (
      <GuessGrid
        rows={detail.guesses.length}
        label="Your guesses"
        win={detail.outcome === "solved"}
        guesses={detail.guesses.map((guess, i) => ({ guess, marks: decodeMarks(detail.marks?.[i] ?? "aaaaa") }))}
      />
    );
  }
  const words = resultWords(puzzle.type, detail);
  if (!words) return null;
  const solved = detail.outcome === "solved";
  return (
    <p className="motion-reveal flex items-center gap-2.5 text-lg font-semibold text-fg">
      <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-puzzle/30 bg-puzzle-soft text-puzzle">
        {solved ? <Check className="size-4.5" strokeWidth={3} /> : <Eye className="size-4.5" strokeWidth={2.5} />}
      </span>
      {words}
    </p>
  );
}

function SaveCard({ puzzle, origin }: { puzzle: Puzzle; origin: PuzzleCardOrigin }) {
  const cards = useDiscoveryCards();
  const [state, setState] = useState<{ kind: "idle" | "saving" } | { kind: "error"; message: string }>({ kind: "idle" });
  const saved = cards.status === "ready" ? findDailyCard(cards.value.records, puzzle.id, origin) : undefined;
  if (saved) {
    return (
      <p className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-sm text-fg">
        <Check aria-hidden className="motion-success size-4 text-green" />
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
        {state.kind === "saving" ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <BookmarkPlus aria-hidden />}
        {state.kind === "saving" ? "Saving…" : "Save as a Discovery Card"}
      </Button>
      {state.kind === "error" && (
        <p role="alert" className="w-full text-sm text-danger">
          This couldn’t be saved. {state.message}
        </p>
      )}
    </>
  );
}

interface ShareProps {
  puzzle: Puzzle;
  detail: ResultDetail;
  number: number | null;
  date: DateKey;
}

/** What both shares are made from: never the answer, never the streak (domain/daily/share.ts). */
function shareInput({ puzzle, detail, number, date }: ShareProps): ShareInput {
  return {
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
    locks: detail.locks,
    url: `${window.location.origin}${dailyHref({ date })}`,
  };
}

function ShareResult(props: ShareProps) {
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const sharing = useRef(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  async function share() {
    // Five quick taps open one share sheet.
    if (sharing.current) return;
    sharing.current = true;
    try {
      await shareOnce();
    } finally {
      sharing.current = false;
    }
  }
  async function shareOnce() {
    const text = shareText(shareInput(props));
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
      setCopied(true);
    } catch {
      setStatus("Sharing isn’t available in this browser.");
    }
  }
  return (
    <>
      <Button variant="secondary" onClick={share} className="min-w-28">
        {copied ? <Check aria-hidden className="motion-success text-green" /> : <Share2 aria-hidden />}
        {copied ? "Copied" : "Share"}
      </Button>
      <p aria-live="polite" className={copied ? "sr-only" : "text-sm text-muted"}>
        {status}
      </p>
    </>
  );
}


/**
 * "Share as image" (4.8): a 1080×1920 story picture made on the device (story-image.ts), shared as a file where the
 * browser can (Instagram and the like take it from the share sheet), otherwise saved as a download. It's drawn as
 * soon as the result shows, so the share sheet opens straight from the tap (iOS needs that).
 */
function ShareImage(props: ShareProps) {
  const { puzzle, detail, number, date } = props;
  const anchor = useRef<HTMLSpanElement>(null);
  const [image, setImage] = useState<Promise<Blob> | null>(null);
  const [status, setStatus] = useState("");
  const words = resultWords(puzzle.type, detail) ?? resultWords(puzzle.type, detail, { short: true });
  const make = () => {
    const element = anchor.current?.closest("[data-puzzle-type]") ?? document.documentElement;
    return storyBlob(storyCard(shareInput(props), words), readPalette(element));
  };
  const makeRef = useRef(make);
  useEffect(() => {
    makeRef.current = make;
  });
  // Drawn again only when what's on it changes.
  const key = JSON.stringify([puzzle.id, detail, number, date]);
  useEffect(() => {
    const made = makeRef.current();
    made.catch(() => {});
    setImage(made);
  }, [key]);

  const sharing = useRef(false);
  async function share() {
    if (sharing.current) return;
    sharing.current = true;
    try {
      await shareOnce();
    } finally {
      sharing.current = false;
    }
  }
  async function shareOnce() {
    setStatus("");
    let blob: Blob;
    try {
      blob = await (image ?? make());
    } catch {
      setStatus("The image couldn’t be made in this browser.");
      return;
    }
    const name = storyFileName({ number, date });
    const file = new File([blob], name, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setStatus("Image saved.");
  }

  return (
    <>
      <Button variant="secondary" onClick={share}>
        <ImageDown aria-hidden />
        Share as image
      </Button>
      <span ref={anchor} aria-live="polite" className="text-sm text-muted">
        {status}
      </span>
    </>
  );
}

/**
 * The found word circled in pen (2026-12-07, the study notebook): one loop drawn round it as the result opens, the
 * way you'd circle the answer on a puzzle page. Drawn with motion-draw; with motion off it's simply there.
 */
function PenCircle() {
  return (
    <svg
      aria-hidden
      data-pen-circle
      viewBox="0 0 200 80"
      preserveAspectRatio="none"
      className="pointer-events-none absolute -top-1 -left-1 h-[calc(100%+0.5rem)] w-[calc(100%+0.5rem)] overflow-visible text-green"
    >
      <path
        className="motion-draw"
        pathLength={1}
        d="M 30 16 C 70 2, 160 4, 188 26 C 204 40, 186 70, 120 76 C 60 80, 8 68, 6 42 C 4 22, 40 10, 92 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
