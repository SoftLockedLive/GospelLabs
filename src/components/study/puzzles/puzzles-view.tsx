"use client";

/**
 * Study › Puzzles (4.4): today's puzzle, puzzle packs to play any time, and past daily puzzles. A pack opens with
 * ?pack=, one of its puzzles with ?puzzle=, and its finish screen with ?pack=&finished=1 (the same static page, so
 * every puzzle works offline). Pack puzzles use the daily games and result screen, but they're never shared and never
 * touch the streak or the daily history: the only thing kept is which pack puzzles were solved or had their answer
 * shown.
 *
 * 4.9: a pack says what you're getting into before you start (how many, about how long, and each game in a few
 * words: the one place a game is explained), then one button plays it in order ("Puzzle 3 of 7"), and the last
 * puzzle leads to a short finish screen.
 */
import { Check, ChevronRight, Eye } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { DailyHomeCard, type DailyHomeContent } from "@/components/daily/daily-home-card";
import { AdventPackRow } from "@/components/study/advent/advent-entry";
import { PuzzleList } from "@/components/daily/history-view";
import { ResumableGame } from "@/components/daily/resumable-game";
import { ResultView } from "@/components/daily/result-view";
import { useToday } from "@/components/daily/use-today";
import { BackLink } from "@/components/ui/back-link";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { puzzleAnswerLabel, type PuzzleSummary } from "@/domain/daily/card";
import { localDateKey } from "@/domain/daily/date";
import { packDraftId } from "@/domain/daily/drafts";
import { keepGoing, type StepSummary } from "@/domain/daily/keep-going";
import { findPackPuzzle, packExplorationId, packGames, packMinutes, packProgress, withShownPuzzle, withSolvedPuzzle, type PackProgress, type PuzzlePack } from "@/domain/daily/packs";
import { pastPuzzles } from "@/domain/daily/rotation";
import type { ResultDetail } from "@/domain/daily/results";
import { DAILY_TYPE_LABELS, type DailyType, type Puzzle } from "@/domain/daily/schema";
import { cn } from "@/lib/cn";
import { usePreferences } from "@/lib/preferences";
import { dailyHistoryHref, puzzlesHref } from "@/lib/routes";
import type { Exploration } from "@/domain/study/user-data";
import { useDailyResults, useExplorations } from "@/persistence/study-hooks";
import { useExplorationRecord } from "../shared/use-exploration-record";

export interface PuzzlesViewProps {
  packs: PuzzlePack[];
  /** Today's puzzle, for the card at the top. */
  today: DailyHomeContent;
  /** Every daily puzzle, for the past puzzles list (answers are shown only for puzzles already played). */
  daily: PuzzleSummary[];
  steps: StepSummary[];
}

/** How many past daily puzzles the Puzzles page lists before "All past puzzles". */
const RECENT_PAST = 3;

export function PuzzlesView(props: PuzzlesViewProps) {
  const params = useSearchParams();
  const found = findPackPuzzle(props.packs, params.get("puzzle") ?? "");
  if (found) return <PackPuzzle key={found.puzzle.id} pack={found.pack} puzzle={found.puzzle} steps={props.steps} />;
  const pack = props.packs.find((item) => item.id === params.get("pack"));
  if (pack && params.get("finished")) return <PackFinished pack={pack} />;
  if (pack) return <PackView pack={pack} />;
  return <PuzzlesHub {...props} />;
}

function PuzzlesHub({ packs, today, daily }: PuzzlesViewProps) {
  const progress = useExplorations("puzzle-pack");
  const now = useToday();
  const results = useDailyResults();
  const records = results.status === "ready" ? results.value.records : [];
  const past = now ? pastPuzzles(daily, localDateKey(now)).slice(0, RECENT_PAST) : [];
  const explorations = progress.status === "ready" ? progress.value : [];
  const { hideStreak } = usePreferences();

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-6">
        <BackLink href="/study">Study</BackLink>
        <PageHeader title="Puzzles" />
        <DailyHomeCard content={today} />
      </div>

      <section aria-labelledby="packs-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="packs-heading" className="text-heading text-fg">
            Puzzle packs
          </h2>
          <p className="mt-1 text-sm text-muted">Play them any time.{!hideStreak && " They don’t change your streak."}</p>
        </div>
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {/* December 1 to January 6 only. */}
          <AdventPackRow />
          {packs.map((pack) => (
            <PackRow key={pack.id} pack={pack} progress={packProgress(explorations.find((record) => record.id === packExplorationId(pack.id)), pack)} />
          ))}
        </ul>
      </section>

      {past.length > 0 && (
        <section aria-labelledby="past-heading" className="flex flex-col gap-3">
          <h2 id="past-heading" className="text-heading text-fg">
            Past puzzles
          </h2>
          <PuzzleList puzzles={past} results={records} />
          <Link href={dailyHistoryHref()} className="inline-flex min-h-11 w-fit items-center text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
            All past puzzles
          </Link>
        </section>
      )}
    </div>
  );
}

/** Each game in a few words, from how it's played. Shown once, on the pack page, beside the game's name. */
const GAME_HOW: Record<DailyType, string> = {
  "who-am-i": "Name the person from the clues.",
  "verse-wordle": "Guess the five-letter word.",
  "verse-detective": "Find the phrase that matches the clue.",
  connections: "Sort nine tiles into three groups.",
  "escape-room": "Search the room and open the locks.",
};

/** "7 puzzles · About 23 min" */
const packSize = (pack: PuzzlePack) => `${pack.puzzles.length} puzzles · About ${packMinutes(pack)} min`;

function usePackProgress(pack: PuzzlePack): PackProgress | null {
  const progress = useExplorations("puzzle-pack");
  if (progress.status === "loading") return null;
  const exploration: Exploration | undefined = progress.status === "ready" ? progress.value.find((record) => record.id === packExplorationId(pack.id)) : undefined;
  return packProgress(exploration, pack);
}

/** A pack in the list: what it is, how long, which games, and how far along. */
function PackRow({ pack, progress }: { pack: PuzzlePack; progress: PackProgress }) {
  // Lines break between the parts, never inside a game's name.
  const parts = [`${pack.puzzles.length} puzzles`, `About ${packMinutes(pack)} min`, ...packGames(pack).map(({ type }) => DAILY_TYPE_LABELS[type])];
  return (
    <li>
      <Link href={puzzlesHref({ pack: pack.id })} className="group flex min-h-16 items-center gap-4 py-3 hover:bg-surface-raised sm:px-2">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="text-[1.0625rem] font-semibold text-fg">{pack.title}</span>
            {progress.complete ? (
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-fg">
                <Check aria-hidden className="size-4 self-center text-green" strokeWidth={3} />
                Done
              </span>
            ) : (
              progress.done > 0 && (
                <span className="text-sm text-muted tabular-nums">
                  {progress.done} of {progress.total} done
                </span>
              )
            )}
          </span>
          <span className="block text-sm text-muted">{pack.description}</span>
          <span className="block text-sm text-muted">
            {parts.map((part, index) => (
              <Fragment key={part}>
                {index > 0 && (index > 2 ? ", " : " · ")}
                <span className="whitespace-nowrap">{part}</span>
              </Fragment>
            ))}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

function PackView({ pack }: { pack: PuzzlePack }) {
  const progress = usePackProgress(pack);
  const nextIndex = progress && !progress.complete ? progress.next : null;
  const start = progress?.complete || nextIndex === null ? pack.puzzles[0] : pack.puzzles[nextIndex];
  const label = !progress ? "" : progress.complete ? "Play again" : progress.done === 0 ? "Start" : `Continue · puzzle ${nextIndex! + 1} of ${progress.total}`;
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={puzzlesHref()}>Puzzles</BackLink>
      <PageHeader eyebrow="Puzzle pack" title={pack.title} description={pack.description} />

      <section aria-label="What’s in this pack" className="flex flex-col gap-4">
        <p className="text-[0.9375rem] font-semibold text-fg">{packSize(pack)}</p>
        <ul aria-label="The games" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-x-12">
          {packGames(pack).map(({ type }) => (
            <li key={type} data-puzzle-type={type} className="flex items-center gap-3">
              <span className="min-w-0">
                <span className="block font-semibold text-fg">
                  <span className="marker [--marker:var(--puzzle)] [--marker-strength:30%]">{DAILY_TYPE_LABELS[type]}</span>
                </span>
                <span className="block text-sm text-muted">{GAME_HOW[type]}</span>
              </span>
            </li>
          ))}
        </ul>
        {/* Until what's done has loaded, a placeholder: "Start" must never turn into "Continue" under a finger. */}
        {progress ? (
          <ButtonLink href={puzzlesHref({ pack: pack.id, puzzle: start.id })} size="lg" className="w-full min-w-40 border-b-4 border-accent-strong sm:w-fit">
            {label}
          </ButtonLink>
        ) : (
          <Skeleton className="h-12 w-full rounded-lg sm:w-48" />
        )}
      </section>

      <ol aria-label="Puzzles in this pack" className="flex flex-col divide-y divide-line border-y border-line">
        {pack.puzzles.map((puzzle, index) => {
          const status = progress?.status.get(puzzle.id) ?? "open";
          const done = status !== "open";
          const isNext = index === nextIndex && (progress?.done ?? 0) > 0;
          return (
            <li key={puzzle.id}>
              <Link
                href={puzzlesHref({ pack: pack.id, puzzle: puzzle.id })}
                aria-current={isNext ? "step" : undefined}
                className={cn(
                  "group flex min-h-16 items-center gap-4 py-3 hover:bg-surface-raised sm:px-2",
                  isNext && "-mx-3 rounded-lg bg-accent-soft px-3 hover:bg-accent-soft sm:-mx-0 sm:px-2",
                )}
              >
                <span aria-hidden className="flex w-7 shrink-0 justify-center">
                  {done ? (
                    <span className="inline-flex size-7 items-center justify-center rounded-full bg-green-soft text-green">
                      <Check className="size-4" strokeWidth={3} />
                    </span>
                  ) : (
                    <span className="font-serif text-lg text-muted tabular-nums">{index + 1}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-fg">{done ? puzzleAnswerLabel(puzzle) : DAILY_TYPE_LABELS[puzzle.type]}</span>
                  <span className="block text-sm text-muted">{done ? DAILY_TYPE_LABELS[puzzle.type] : puzzle.title}</span>
                </span>
                {status === "solved" && <span className="text-sm text-muted">Solved</span>}
                {status === "shown" && (
                  <span className="inline-flex items-center gap-1 text-sm text-muted">
                    <Eye aria-hidden className="size-4" />
                    Answer shown
                  </span>
                )}
                {isNext && <span className="text-sm font-semibold text-accent">Next</span>}
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** After a pack's last puzzle: a short end, with no score. The way back to the pack is the back link. */
function PackFinished({ pack }: { pack: PuzzlePack }) {
  const progress = usePackProgress(pack);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const left = progress && !progress.complete && progress.next !== null ? progress.next : null;
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={puzzlesHref({ pack: pack.id })}>{pack.title}</BackLink>
      <section aria-labelledby="finished-heading" className="flex flex-col items-start gap-5 py-4">
        <span aria-hidden className="motion-success inline-flex size-14 items-center justify-center rounded-xl border-2 border-green/25 bg-green-soft text-green">
          <Check className="size-7" strokeWidth={3} />
        </span>
        <div>
          <p className="kicker text-muted">{left === null ? "Pack finished" : "End of the pack"}</p>
          <h1 id="finished-heading" ref={heading} tabIndex={-1} className="mt-1 text-title text-fg outline-none">
            {pack.title}
          </h1>
          {progress && (
            <p className="mt-2 text-base text-muted">
              {left === null ? `All ${progress.total} puzzles done.` : `${progress.done} of ${progress.total} done.`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {left !== null ? (
            <ButtonLink href={puzzlesHref({ pack: pack.id, puzzle: pack.puzzles[left].id })} size="lg" className="border-b-4 border-accent-strong">
              Continue · puzzle {left + 1} of {pack.puzzles.length}
            </ButtonLink>
          ) : (
            <ButtonLink href={puzzlesHref()} size="lg" className="border-b-4 border-accent-strong">
              More puzzle packs
            </ButtonLink>
          )}
        </div>
      </section>
    </div>
  );
}

/** A pack puzzle's result shows no streak. */
const NO_STREAK = () => false;

function PackPuzzle({ pack, puzzle, steps }: { pack: PuzzlePack; puzzle: Puzzle; steps: StepSummary[] }) {
  const record = useExplorationRecord(packExplorationId(pack.id));
  const [round, setRound] = useState(0);
  const [detail, setDetail] = useState<ResultDetail | null>(null);
  const index = pack.puzzles.findIndex((item) => item.id === puzzle.id);
  const nextPuzzle = pack.puzzles[index + 1];

  // A finish made before what's already done has loaded waits here until it has, so it's never lost.
  const pending = useRef<ResultDetail["outcome"] | null>(null);
  const { ready, update } = record;
  const markDone = useCallback(
    (outcome: ResultDetail["outcome"]) =>
      update((current, now) => (outcome === "solved" ? withSolvedPuzzle : withShownPuzzle)(current, pack.id, puzzle.id, now), { immediate: true }),
    [update, pack.id, puzzle.id],
  );
  useEffect(() => {
    if (ready && pending.current && markDone(pending.current)) pending.current = null;
  }, [ready, markDone]);

  function finish(result: ResultDetail) {
    if (!markDone(result.outcome)) pending.current = result.outcome;
    setDetail(result);
  }

  const header = (
    <header className="flex flex-col gap-1 border-b-2 border-fg pb-3">
      <p className="kicker text-muted">
        Puzzle {index + 1} of {pack.puzzles.length} · {pack.title}
      </p>
      <h1 data-puzzle-type={puzzle.type} className="mt-1 font-serif text-[2.125rem] leading-[2.5rem] font-bold tracking-[-0.015em] text-fg">
        <span className="marker [--marker:var(--puzzle)] [--marker-strength:30%]">{DAILY_TYPE_LABELS[puzzle.type]}</span>
      </h1>
      <p className="text-base text-muted">{puzzle.title}</p>
    </header>
  );

  if (detail) {
    return (
      <div className="flex flex-col gap-8">
        <BackLink href={puzzlesHref({ pack: pack.id })}>{pack.title}</BackLink>
        {header}
        <ResultView
          focusHeading
          puzzle={puzzle}
          detail={detail}
          number={null}
          mode="pack"
          today=""
          results={[]}
          hasPuzzle={NO_STREAK}
          showStreak={false}
          milestone={null}
          next={keepGoing(puzzle, steps)}
          onPlayAgain={() => {
            setDetail(null);
            setRound((current) => current + 1);
          }}
          packLinks={[
            nextPuzzle
              ? { href: puzzlesHref({ pack: pack.id, puzzle: nextPuzzle.id }), label: "Next puzzle", primary: true }
              : { href: puzzlesHref({ pack: pack.id, finished: true }), label: "Finish", primary: true },
            { href: puzzlesHref({ pack: pack.id }), label: `Back to ${pack.title}` },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={puzzlesHref({ pack: pack.id })}>{pack.title}</BackLink>
      {header}
      {record.loadError && (
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-fg">
          What you’ve done couldn’t be loaded, so this one may not be marked done. {record.loadError}
        </p>
      )}
      {/* A half-played pack puzzle carries on too; finishing it never writes a daily result. */}
      <ResumableGame key={round} draftId={packDraftId(pack.id, puzzle.id)} kind="pack" fresh={round > 0} puzzle={puzzle} onFinish={finish} />
    </div>
  );
}

export function PuzzlesLoading() {
  return (
    <div role="status" aria-label="Loading puzzles" className="flex flex-col gap-4">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-9 w-56" />
      <SkeletonText lines={4} />
    </div>
  );
}
