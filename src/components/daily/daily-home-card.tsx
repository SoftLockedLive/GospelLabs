"use client";

/**
 * Today's puzzle, at the top of Home: its type, title, about how long it
 * takes, and the streak (unless hidden), then Play ("Continue · 2 guesses"
 * when it's half played). Once it's done: done,
 * the streak, and a way to past puzzles. Nothing shows before the first
 * puzzle; with no puzzle today, it offers the practice archive.
 */
import { ArrowRight, Check, Puzzle } from "lucide-react";
import Link from "next/link";
import type { PuzzleSummary } from "@/domain/daily/card";
import { daysBetween, localDateKey } from "@/domain/daily/date";
import { dailyDraftId, draftProgressWords } from "@/domain/daily/drafts";
import { puzzleForDate, puzzleNumber } from "@/domain/daily/rotation";
import { DAILY_TYPE_LABELS, DAILY_TYPE_MINUTES, type DailySchedule } from "@/domain/daily/schema";
import { puzzleDays } from "@/domain/daily/streak";
import { usePreferences } from "@/lib/preferences";
import { dailyHistoryHref, dailyHref } from "@/lib/routes";
import { useDailyResults, usePuzzleDraft } from "@/persistence/study-hooks";
import { StreakLine } from "./streak";
import { useToday } from "./use-today";

export interface DailyHomeContent {
  /** Puzzle summaries without answers: the Home page never needs them. */
  puzzles: Omit<PuzzleSummary, "answer">[];
  schedule: Pick<DailySchedule, "startDate">;
}

/** Follows useToday, so a resumed app moves on to the new day's puzzle. */
export function DailyHomeCard({ content }: { content: DailyHomeContent }) {
  const now = useToday();
  const results = useDailyResults();
  const { hideStreak } = usePreferences();
  const draft = usePuzzleDraft(now ? dailyDraftId(localDateKey(now)) : null);
  if (!now || content.puzzles.length === 0) return null;
  const today = localDateKey(now);
  if (daysBetween(content.puzzles[0].date, today) < 0) return null;
  const records = results.status === "ready" ? results.value.records : [];
  const puzzle = puzzleForDate(content.puzzles, today);
  const done = records.some((result) => result.date === today);
  const number = puzzleNumber(content.schedule, today);
  const hasPuzzle = puzzleDays(content.puzzles);
  const progress = puzzle && draft.status === "ready" && draft.value ? draftProgressWords(draft.value, puzzle) : null;

  if (!puzzle) {
    return (
      <Link href={dailyHref()} className="group flex min-h-16 w-full max-w-xl lg:max-w-none items-center gap-4 rounded-xl border border-line bg-surface p-4 hover:bg-surface-raised">
        <Puzzle aria-hidden className="size-6 shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">Play a past puzzle</span>
          <span className="block text-sm text-muted">There’s no new one today.</span>
        </span>
        <ArrowRight aria-hidden className="size-5 shrink-0 text-muted" />
      </Link>
    );
  }

  if (done) {
    return (
      <section aria-label="Today’s puzzle" className="flex w-full max-w-xl lg:max-w-none flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface p-4">
        <Check aria-hidden className="size-5 shrink-0 text-green" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">Today’s puzzle is done</span>
          {!hideStreak && <StreakLine results={records} today={today} hasPuzzle={hasPuzzle} className="font-normal text-muted" />}
        </span>
        <span className="flex gap-4">
          <Link href={dailyHref()} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:text-accent-strong">
            See it again
          </Link>
          <Link href={dailyHistoryHref()} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:text-accent-strong">
            Past puzzles
          </Link>
        </span>
      </section>
    );
  }

  return (
    // Compact, so on a phone the rest of the top of Home still fits on the first screen.
    <Link href={dailyHref()} data-puzzle-type={puzzle.type} className="clipping graph group flex w-full max-w-xl lg:max-w-none">
      <span className="flex flex-1 items-center gap-3 px-4 py-3 sm:gap-4 sm:p-4">
      <span className="min-w-0 flex-1">
        <span className="kicker block text-muted">Today’s puzzle{number && ` · #${number}`}</span>
        <span className="block font-serif text-lg font-bold text-fg"><span className="marker [--marker:var(--puzzle)] [--marker-strength:30%]">{DAILY_TYPE_LABELS[puzzle.type]}</span></span>
        <span className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
          <span>
            {puzzle.title} · About {DAILY_TYPE_MINUTES[puzzle.type]} min
          </span>
          {!hideStreak && <StreakLine results={records} today={today} hasPuzzle={hasPuzzle} className="font-normal text-muted" />}
        </span>
      </span>
      <span className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border-b-4 border-accent-strong bg-accent px-4 text-[0.9375rem] font-semibold text-accent-fg group-hover:bg-accent-strong">
        {progress ? `Continue · ${progress}` : "Play"}
        <ArrowRight aria-hidden className="size-4" />
      </span>
      </span>
    </Link>
  );
}
