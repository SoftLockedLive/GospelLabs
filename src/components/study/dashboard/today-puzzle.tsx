"use client";

/**
 * The top of Home (4.5): today's puzzle, big, with Home's one primary button (Play, or "Continue · 2 guesses"
 * when it's half played, 4.6). Once it's done, the card is a quiet "done" line and "More puzzles" lists a few pack
 * puzzles not yet solved (no button of its own: it would open the first row); with no new puzzle today the list
 * shows too. From December 1 to January 6 the card wears a small star in the warm
 * `season` colour; nothing moves, so it's the same with reduced motion.
 */
import { ArrowRight, Check, ChevronRight, Puzzle, Star } from "lucide-react";
import Link from "next/link";
import type { DailyHomeContent } from "@/components/daily/daily-home-card";
import { StreakLine, streakWords } from "@/components/daily/streak";
import { useToday } from "@/components/daily/use-today";
import { PuzzleTypeMark } from "@/components/daily/puzzle-type";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { daysBetween, localDateKey } from "@/domain/daily/date";
import { dailyDraftId, draftProgressWords } from "@/domain/daily/drafts";
import { puzzleForDate, puzzleNumber } from "@/domain/daily/rotation";
import { DAILY_TYPE_LABELS, DAILY_TYPE_MINUTES } from "@/domain/daily/schema";
import { puzzleDays } from "@/domain/daily/streak";
import { cn } from "@/lib/cn";
import { usePreferences } from "@/lib/preferences";
import { dailyHistoryHref, dailyHref, puzzlesHref } from "@/lib/routes";
import { isChristmasSeason } from "@/lib/season";
import { useDailyResults, useExplorations, usePuzzleDraft } from "@/persistence/study-hooks";
import { keepPlaying, type KeepPlayingItem, type PackSummary } from "./keep-playing";

const CARD = "w-full max-w-xl rounded-xl border bg-surface p-5 sm:p-6 lg:max-w-none";

export function TodayPuzzle({ content, packs }: { content: DailyHomeContent; packs: readonly PackSummary[] }) {
  const now = useToday();
  const results = useDailyResults();
  const packProgress = useExplorations("puzzle-pack");
  const { hideStreak } = usePreferences();
  const draft = usePuzzleDraft(now ? dailyDraftId(localDateKey(now)) : null);
  if (content.puzzles.length === 0) return null;
  if (!now || results.status === "loading") return <PuzzleSkeleton />;
  const more = packProgress.status === "loading" ? [] : keepPlaying(packs, packProgress.status === "ready" ? packProgress.value : []);

  const today = localDateKey(now);
  const season = isChristmasSeason(now);
  const records = results.status === "ready" ? results.value.records : [];
  const started = daysBetween(content.puzzles[0].date, today) >= 0;
  const puzzle = started ? puzzleForDate(content.puzzles, today) : undefined;
  const done = records.some((result) => result.date === today);
  const number = puzzleNumber(content.schedule, today);
  const hasPuzzle = puzzleDays(content.puzzles);
  const streak = !hideStreak && streakWords(records, today, hasPuzzle) && <StreakLine results={records} today={today} hasPuzzle={hasPuzzle} className="font-normal text-muted" />;
  // Half played: "Continue · 2 guesses". A draft that doesn't fit today's puzzle is ignored.
  const progress = puzzle && draft.status === "ready" && draft.value ? draftProgressWords(draft.value, puzzle) : null;

  if (puzzle && !done) {
    return (
      // A tile (globals.css): the whole card is the link, and pressing it pushes it down onto its base, which wears
      // the puzzle type's tint (the season's colour from December 1 to January 6).
      <Link
        href={dailyHref()}
        data-puzzle-type={puzzle.type}
        className={cn("tile group w-full max-w-xl lg:max-w-none xl:flex-1", season && "[--tile-edge:color-mix(in_srgb,var(--season)_60%,var(--surface))]")}
      >
        <span className={cn("tile-face flex-col items-stretch justify-between p-5 sm:p-6", season && "border-season/60")}>
          {/* With very big text the mark goes above the words instead of squeezing them. */}
          <span className="flex flex-wrap items-start gap-4">
            <PuzzleTypeMark type={puzzle.type} className="mt-1" />
            <span className="min-w-0 flex-1 basis-[min(10rem,100%)]">
              <span className="flex items-center gap-2">
                <span className="kicker text-muted">Today’s puzzle{number && ` · #${number}`}</span>
                {season && <SeasonStar />}
              </span>
              <span className="mt-0.5 block font-serif text-[1.75rem] leading-[2.125rem] font-medium text-fg">{DAILY_TYPE_LABELS[puzzle.type]}</span>
              <span className="mt-1 block text-[0.9375rem] text-pretty text-muted">
                {puzzle.title} · About {DAILY_TYPE_MINUTES[puzzle.type]} min
              </span>
            </span>
          </span>
          <span className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            {streak ? <span className="block">{streak}</span> : <span aria-hidden />}
            <span className={cn(buttonClasses({ size: "lg" }), "ml-auto min-w-32 border-b-4 border-accent-strong px-6 group-hover:bg-accent-strong")}>
              {progress ? `Continue · ${progress}` : "Play"}
              <ArrowRight aria-hidden />
            </span>
          </span>
        </span>
      </Link>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {done ? (
        <section aria-label="Today’s puzzle" className={cn(CARD, "flex flex-col gap-1", season ? "border-season/60" : "border-line")}>
          <p className="flex items-center gap-2 font-semibold text-fg">
            <Check aria-hidden className="size-5 shrink-0 text-green" />
            Today’s puzzle is done
            {season && <SeasonStar />}
          </p>
          {streak && <span className="block">{streak}</span>}
          <span className="mt-1 flex flex-wrap gap-x-5">
            <Link href={dailyHref()} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:text-accent-strong">
              See it again
            </Link>
            <Link href={dailyHistoryHref()} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:text-accent-strong">
              Past puzzles
            </Link>
          </span>
        </section>
      ) : (
        started && (
          <Link href={dailyHref()} className="group flex min-h-16 w-full max-w-xl items-center gap-4 rounded-xl border border-line bg-surface p-4 hover:bg-surface-raised lg:max-w-none">
            <Puzzle aria-hidden className="size-6 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 font-semibold text-fg">
                Play a past puzzle
                {season && <SeasonStar />}
              </span>
              <span className="block text-sm text-muted">There’s no new one today.</span>
            </span>
            <ArrowRight aria-hidden className="size-5 shrink-0 text-muted" />
          </Link>
        )
      )}
      <MorePuzzles items={more} />
    </div>
  );
}

/** The Christmas mark: a small filled star, never animated. */
function SeasonStar() {
  return <Star aria-hidden data-season-star fill="currentColor" strokeWidth={1.5} className="size-4 shrink-0 text-season" />;
}

function PuzzleSkeleton() {
  return (
    <div role="status" aria-label="Loading today’s puzzle" className={cn(CARD, "flex flex-col gap-2 border-line")}>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-4 w-56" />
      <Skeleton className="mt-4 h-12 w-full" />
    </div>
  );
}

/** Pack puzzles not yet solved, started packs first. */
function MorePuzzles({ items }: { items: readonly KeepPlayingItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="more-puzzles-heading" className="motion-reveal min-w-0">
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 id="more-puzzles-heading" className="text-heading text-fg">
          More puzzles
        </h2>
        <Link href={puzzlesHref()} className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-accent hover:text-accent-strong">
          All puzzles
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      {/* Three across, except beside Connect on wide screens (xl), where they stack under the done card. */}
      <ul className="flex flex-col divide-y divide-line border-y border-line sm:grid sm:grid-cols-3 sm:gap-3 sm:divide-y-0 sm:border-0 xl:grid-cols-1 xl:gap-2">
        {items.map(({ pack, puzzle }) => (
          <li key={puzzle.id} className="min-w-0">
            <Link
              href={puzzlesHref({ pack: pack.id, puzzle: puzzle.id })}
              className="group flex h-full min-h-16 items-center gap-3 py-3 hover:bg-surface-raised sm:rounded-xl sm:border sm:border-line sm:bg-surface sm:p-4 sm:hover:border-line-strong"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-muted">{pack.title}</span>
                <span className="block font-semibold text-fg">{DAILY_TYPE_LABELS[puzzle.type]}</span>
                <span className="block truncate text-sm text-muted">{puzzle.title}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
