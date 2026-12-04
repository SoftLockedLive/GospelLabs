"use client";

/**
 * Past puzzles: every puzzle up to today, with what you did on the days you
 * played. Any past puzzle can be played again as practice. Personal bests
 * live here and nowhere else.
 */
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import type { PuzzleSummary } from "@/domain/daily/card";
import { daysBetween, formatShortDateKey, localDateKey } from "@/domain/daily/date";
import type { DailyResult } from "@/domain/daily/results";
import { DAILY_TYPE_LABELS } from "@/domain/daily/schema";
import { currentStreak, dates, personalBests, puzzleDays } from "@/domain/daily/streak";
import { usePreferences } from "@/lib/preferences";
import { dailyHref } from "@/lib/routes";
import { useDailyResults } from "@/persistence/study-hooks";
import { resultWords } from "./marks";
import { StreakLine } from "./streak";
import { useToday } from "./use-today";

export function HistoryView({ puzzles }: { puzzles: PuzzleSummary[] }) {
  const now = useToday();
  const results = useDailyResults();
  const { hideStreak } = usePreferences();
  if (!now || results.status === "loading") {
    return (
      <div role="status" aria-label="Loading past puzzles" className="flex flex-col gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    );
  }
  const today = localDateKey(now);
  const records = results.status === "ready" ? results.value.records : [];
  const shown = puzzles.filter((puzzle) => daysBetween(puzzle.date, today) >= 0).sort((a, b) => b.date.localeCompare(a.date));
  const bests = personalBests(records);
  const hasPuzzle = puzzleDays(puzzles);

  return (
    <div className="flex flex-col gap-8">
      {results.status === "error" && (
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-fg">
          Your results couldn’t be loaded. {results.error.message}
        </p>
      )}
      {!hideStreak && records.length > 0 && (
        <section aria-label="Your streak" className="flex flex-col gap-1.5">
          <StreakLine results={records} today={today} hasPuzzle={hasPuzzle} className="text-base" />
          {/* Only once a missed day has been covered: before that it would explain something that hasn't happened. */}
          {currentStreak(dates(records), today, hasPuzzle).graceDays > 0 && (
            <p data-daily-streak className="text-sm leading-relaxed text-muted">
              You missed a day, and your streak kept going: one missed day a week is fine.
            </p>
          )}
        </section>
      )}

      {(bests.whoAmI || bests.wordle || bests.detective || bests.groups || bests.escape) && (
        <section aria-labelledby="bests-heading" className="flex flex-col gap-3">
          <h2 id="bests-heading" className="text-heading text-fg">
            Your bests
          </h2>
          <dl className="flex flex-col divide-y divide-line border-y border-line">
            {bests.whoAmI && (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-fg">{DAILY_TYPE_LABELS["who-am-i"]}</dt>
                <dd className="text-sm text-muted">
                  {resultWords("who-am-i", { outcome: "solved", cluesUsed: bests.whoAmI.cluesUsed })} · {formatShortDateKey(bests.whoAmI.date)}
                </dd>
              </div>
            )}
            {bests.wordle && (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-fg">{DAILY_TYPE_LABELS["verse-wordle"]}</dt>
                <dd className="text-sm text-muted">
                  Found in {bests.wordle.guesses} {bests.wordle.guesses === 1 ? "guess" : "guesses"} · {formatShortDateKey(bests.wordle.date)}
                </dd>
              </div>
            )}
            {bests.detective && (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-fg">{DAILY_TYPE_LABELS["verse-detective"]}</dt>
                <dd className="text-sm text-muted">
                  {resultWords("verse-detective", { outcome: "solved", tapsUsed: bests.detective.tapsUsed })} · {formatShortDateKey(bests.detective.date)}
                </dd>
              </div>
            )}
            {bests.groups && (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-fg">{DAILY_TYPE_LABELS.connections}</dt>
                <dd className="text-sm text-muted">
                  {bests.groups.mistakes === 0 ? "No mistakes" : `${bests.groups.mistakes} ${bests.groups.mistakes === 1 ? "mistake" : "mistakes"}`} · {formatShortDateKey(bests.groups.date)}
                </dd>
              </div>
            )}
            {bests.escape && (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-fg">{DAILY_TYPE_LABELS["escape-room"]}</dt>
                <dd className="text-sm text-muted">
                  {resultWords("escape-room", { outcome: "solved", hintsUsed: bests.escape.hintsUsed }, { short: true })} · {formatShortDateKey(bests.escape.date)}
                </dd>
              </div>
            )}
          </dl>
        </section>
      )}

      <section aria-labelledby="list-heading" className="flex flex-col gap-3">
        <h2 id="list-heading" className="text-heading text-fg">
          Puzzles
        </h2>
        {shown.length > 0 ? (
          <PuzzleList puzzles={shown} results={records} today={today} />
        ) : (
          <p className="text-muted">No puzzles yet. The first one opens on {puzzles[0] ? formatShortDateKey(puzzles[0].date) : "a day soon"}.</p>
        )}
      </section>
    </div>
  );
}

/** Puzzles as rows: open one to see its result or play it as practice. */
export function PuzzleList({ puzzles, results, today }: { puzzles: readonly PuzzleSummary[]; results: readonly DailyResult[]; today?: string }) {
  const byDate = new Map(results.map((result) => [result.date, result]));
  return (
    <ul className="flex flex-col divide-y divide-line border-y border-line">
      {puzzles.map((puzzle) => {
        const result = byDate.get(puzzle.date);
        const isToday = puzzle.date === today;
        return (
          <li key={puzzle.id}>
            <Link href={isToday ? dailyHref() : dailyHref({ date: puzzle.date })} className="group flex min-h-16 items-center gap-4 py-3 hover:bg-surface-raised">
              <span className="w-14 shrink-0 text-sm font-semibold text-muted">{isToday ? "Today" : formatShortDateKey(puzzle.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-fg">{result ? puzzle.answer : DAILY_TYPE_LABELS[puzzle.type]}</span>
                <span className="block text-sm text-muted">
                  {result ? DAILY_TYPE_LABELS[puzzle.type] : puzzle.title}
                  {!result && " · "}
                  {!result && (isToday ? "Play" : "Play for practice")}
                </span>
              </span>
              {result && <ResultSummary result={result} />}
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** How it went, in a few words beside the answer: "2 clues", "No mistakes", "Answer shown". */
function ResultSummary({ result }: { result: DailyResult }) {
  const words = resultWords(result.type, result, { short: true });
  return words ? <span className="shrink-0 text-sm text-muted">{words}</span> : null;
}
