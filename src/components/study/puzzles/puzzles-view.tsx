"use client";

/**
 * Study › Puzzles (4.4): today's puzzle, puzzle packs to play any time, and past daily puzzles. A pack opens with
 * ?pack=, and one of its puzzles with ?puzzle= (the same static page, so every puzzle works offline). Pack puzzles
 * use the daily games and result screen, but they're never shared and never touch the streak or the daily
 * history: the only thing kept is which pack puzzles were solved.
 */
import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { DailyHomeCard, type DailyHomeContent } from "@/components/daily/daily-home-card";
import { AdventPackRow } from "@/components/study/advent/advent-entry";
import { PuzzleList } from "@/components/daily/history-view";
import { ResumableGame } from "@/components/daily/resumable-game";
import { ResultView } from "@/components/daily/result-view";
import { useToday } from "@/components/daily/use-today";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { puzzleAnswerLabel, type PuzzleSummary } from "@/domain/daily/card";
import { localDateKey } from "@/domain/daily/date";
import { packDraftId } from "@/domain/daily/drafts";
import { keepGoing, type StepSummary } from "@/domain/daily/keep-going";
import { findPackPuzzle, packExplorationId, solvedInPack, withSolvedPuzzle, type PuzzlePack } from "@/domain/daily/packs";
import { pastPuzzles } from "@/domain/daily/rotation";
import type { ResultDetail } from "@/domain/daily/results";
import { DAILY_TYPE_LABELS, type Puzzle } from "@/domain/daily/schema";
import { usePreferences } from "@/lib/preferences";
import { dailyHistoryHref, puzzlesHref } from "@/lib/routes";
import { useDailyResults, useExplorations } from "@/persistence/study-hooks";
import { useExplorationRecord } from "../shared/use-exploration-record";
import { PuzzleTypeMark } from "@/components/daily/puzzle-type";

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
          {packs.map((pack) => {
            const solved = solvedInPack(
              explorations.find((record) => record.id === packExplorationId(pack.id)),
              pack,
            ).length;
            return (
              <li key={pack.id}>
                <Link href={puzzlesHref({ pack: pack.id })} className="group flex min-h-16 items-center gap-4 py-3 hover:bg-surface-raised sm:px-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[1.0625rem] font-semibold text-fg">{pack.title}</span>
                    <span className="block text-sm text-muted">{pack.description}</span>
                    <span className="block text-sm text-muted">
                      {pack.puzzles.length} puzzles{solved > 0 && ` · ${solved} solved`}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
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

function PackView({ pack }: { pack: PuzzlePack }) {
  const progress = useExplorations("puzzle-pack");
  const exploration = progress.status === "ready" ? progress.value.find((record) => record.id === packExplorationId(pack.id)) : undefined;
  const solved = new Set(solvedInPack(exploration, pack));
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={puzzlesHref()}>Puzzles</BackLink>
      <PageHeader eyebrow="Puzzle pack" title={pack.title} description={pack.description} />
      <ol aria-label="Puzzles in this pack" className="flex flex-col divide-y divide-line border-y border-line">
        {pack.puzzles.map((puzzle, index) => {
          const done = solved.has(puzzle.id);
          return (
            <li key={puzzle.id}>
              <Link href={puzzlesHref({ pack: pack.id, puzzle: puzzle.id })} className="group flex min-h-16 items-center gap-4 py-3 hover:bg-surface-raised sm:px-2">
                <span aria-hidden className="w-6 shrink-0 text-center font-serif text-lg text-muted tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-fg">{done ? puzzleAnswerLabel(puzzle) : DAILY_TYPE_LABELS[puzzle.type]}</span>
                  <span className="block text-sm text-muted">{done ? DAILY_TYPE_LABELS[puzzle.type] : puzzle.title}</span>
                </span>
                {done && (
                  <span className="inline-flex items-center gap-1 text-sm text-muted">
                    <Check aria-hidden className="size-4 text-green" />
                    Solved
                  </span>
                )}
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ol>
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

  // A solve made before what's already solved has loaded waits here until it has, so it's never lost.
  const pendingSolve = useRef(false);
  const { ready, update } = record;
  const markSolved = useCallback(
    () => update((current, now) => withSolvedPuzzle(current, pack.id, puzzle.id, now), { immediate: true }),
    [update, pack.id, puzzle.id],
  );
  useEffect(() => {
    if (ready && pendingSolve.current && markSolved()) pendingSolve.current = false;
  }, [ready, markSolved]);

  function finish(result: ResultDetail) {
    if (result.outcome === "solved" && !markSolved()) pendingSolve.current = true;
    setDetail(result);
  }

  const header = (
    <header className="flex flex-col gap-1">
      <p className="kicker text-muted">
        {pack.title} · {index + 1} of {pack.puzzles.length}
      </p>
      <h1 className="mt-1 flex items-center gap-3 text-title text-fg">
        <PuzzleTypeMark type={puzzle.type} size="sm" />
        {DAILY_TYPE_LABELS[puzzle.type]}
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
            ...(nextPuzzle ? [{ href: puzzlesHref({ pack: pack.id, puzzle: nextPuzzle.id }), label: "Next puzzle", primary: true }] : []),
            { href: puzzlesHref({ pack: pack.id }), label: nextPuzzle ? `All of ${pack.title}` : `Back to ${pack.title}` },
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
          What you’ve solved couldn’t be loaded, so this one may not be marked solved. {record.loadError}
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
