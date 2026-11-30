"use client";

/**
 * The streak, where it's shown: on the Home card, the result screen, and
 * history, never on a share. Hidden everywhere with Settings › Study › Hide
 * my streak. A missed day is never a failure: with no streak, the line just
 * invites a new one. Elements carry data-daily-streak so the e2e wording
 * checks know where a streak may appear.
 */
import { Flame, Sprout } from "lucide-react";
import { useEffect, useState } from "react";
import { addDays, type DateKey, WEEKDAYS, weekdayOf } from "@/domain/daily/date";
import type { DailyResult } from "@/domain/daily/results";
import { currentStreak, dates, type Milestone, type PuzzleDays } from "@/domain/daily/streak";
import { cn } from "@/lib/cn";

/** `hasPuzzle` says which days had a puzzle: a day without one is never a miss (streak.ts). */
export function streakWords(results: readonly Pick<DailyResult, "date">[], today: DateKey, hasPuzzle: PuzzleDays): string | null {
  const { days, playedToday } = currentStreak(dates(results), today, hasPuzzle);
  if (days > 0) return `${days}-day streak`;
  if (results.length === 0) return null;
  // No puzzle today: nothing to invite to.
  return playedToday || !hasPuzzle(today) ? null : "Play today to start a new streak";
}

export function StreakLine({
  results,
  today,
  hasPuzzle,
  className,
}: {
  results: readonly Pick<DailyResult, "date">[];
  today: DateKey;
  hasPuzzle: PuzzleDays;
  className?: string;
}) {
  const words = streakWords(results, today, hasPuzzle);
  if (!words) return null;
  const active = !words.startsWith("Play");
  return (
    <span data-daily-streak className={cn("inline-flex items-center gap-1.5 text-sm font-medium text-fg", className)}>
      {active ? <Flame aria-hidden className="size-4 text-muted" /> : <Sprout aria-hidden className="size-4 text-muted" />}
      {words}
    </span>
  );
}

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"] as const;

/**
 * This calendar week, Sunday to Saturday, as lights under their day letters: a filled light for a day played,
 * a plain ring for a day missed, a dashed ring for a day still to come or a day with no puzzle (it can't be
 * missed), and today ringed and its letter bold. The lights come in one after another (none with reduced motion).
 */
export function WeekLights({ results, today, hasPuzzle }: { results: readonly Pick<DailyResult, "date">[]; today: DateKey; hasPuzzle: PuzzleDays }) {
  const played = new Set(dates(results));
  const sunday = addDays(today, -WEEKDAYS.indexOf(weekdayOf(today)));
  const week = DAY_LETTERS.map((letter, i) => ({ letter, day: addDays(sunday, i) }));
  const count = week.filter(({ day }) => played.has(day)).length;
  return (
    <span data-daily-streak role="img" aria-label={`Played ${count} ${count === 1 ? "day" : "days"} this week`} className="inline-flex items-end gap-2">
      {week.map(({ letter, day }, index) => {
        const isToday = day === today;
        const open = day > today || !hasPuzzle(day);
        return (
          <span key={day} aria-hidden className="flex w-4 flex-col items-center gap-1.5">
            <span className={cn("text-[0.6875rem] leading-none", isToday ? "font-bold text-fg" : "font-medium text-subtle")}>{letter}</span>
            <span
              style={{ "--motion-index": index } as React.CSSProperties}
              className={cn(
                "motion-reveal size-3 rounded-full border-2",
                played.has(day) ? "border-fg bg-fg" : open ? "border-dashed border-line-strong" : "border-line-strong",
                isToday && "ring-2 ring-accent ring-offset-2 ring-offset-canvas",
              )}
            />
          </span>
        );
      })}
    </span>
  );
}

const MILESTONE_WORDS = (milestone: Milestone) =>
  milestone.kind === "puzzles"
    ? { title: `Your ${milestone.count}th puzzle`, text: "Thanks for coming back to the scriptures, day after day." }
    : milestone.days === 7
      ? { title: "A week of puzzles", text: "Seven days of opening the scriptures." }
      : milestone.days === 14
        ? { title: "Two weeks of puzzles", text: "Fourteen days of opening the scriptures." }
        : { title: `${milestone.days} days of puzzles`, text: "A month of opening the scriptures." };

/** A quiet note on the result screen, only on the day a milestone is reached. */
export function MilestoneNote({ milestone }: { milestone: Milestone }) {
  const { title, text } = MILESTONE_WORDS(milestone);
  return (
    <div data-daily-streak className="motion-reveal flex items-start gap-3 rounded-xl bg-surface-sunken p-4">
      <Sprout aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />
      <div>
        <p className="font-semibold text-fg">{title}</p>
        <p className="text-sm text-muted">{text}</p>
      </div>
    </div>
  );
}

const HINT_KEY = "gospel-labs:daily-install-hint";

/**
 * A one-time, dismissable hint: browsers (Safari especially) may clear a site's data after a week without a
 * visit unless it's on the Home Screen. Not shown in the installed app.
 */
export function InstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let dismissed = true;
    try {
      dismissed = window.localStorage.getItem(HINT_KEY) === "dismissed";
    } catch {
      dismissed = true;
    }
    const installed = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    // Shown after the first render, so the static page and the browser agree.
    const timer = setTimeout(() => setShow(!dismissed && !installed), 0);
    return () => clearTimeout(timer);
  }, []);
  if (!show) return null;
  const dismiss = () => {
    try {
      window.localStorage.setItem(HINT_KEY, "dismissed");
    } catch {
      // Storage blocked: hide it for this visit.
    }
    setShow(false);
  };
  return (
    <div data-daily-streak className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-4 text-sm text-muted">
      <p>Add Gospel Labs to your Home Screen so your streak isn’t lost.</p>
      <button type="button" onClick={dismiss} className="min-h-11 font-semibold text-accent hover:text-accent-strong">
        Got it
      </button>
    </div>
  );
}
