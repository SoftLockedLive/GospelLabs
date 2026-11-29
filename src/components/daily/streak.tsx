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
import type { DateKey } from "@/domain/daily/date";
import type { DailyResult } from "@/domain/daily/results";
import { currentStreak, dates, type Milestone } from "@/domain/daily/streak";
import { cn } from "@/lib/cn";

export function streakWords(results: readonly Pick<DailyResult, "date">[], today: DateKey): string | null {
  const { days, playedToday } = currentStreak(dates(results), today);
  if (days > 0) return `${days}-day streak`;
  if (results.length === 0) return null;
  return playedToday ? null : "Play today to start a new streak";
}

export function StreakLine({ results, today, className }: { results: readonly Pick<DailyResult, "date">[]; today: DateKey; className?: string }) {
  const words = streakWords(results, today);
  if (!words) return null;
  const active = !words.startsWith("Play");
  return (
    <span data-daily-streak className={cn("inline-flex items-center gap-1.5 text-sm font-medium text-fg", className)}>
      {active ? <Flame aria-hidden className="size-4 text-muted" /> : <Sprout aria-hidden className="size-4 text-muted" />}
      {words}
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
      <p>Add Gospel Labs to your Home Screen to keep your streak safe.</p>
      <button type="button" onClick={dismiss} className="min-h-11 font-semibold text-accent hover:text-accent-strong">
        Got it
      </button>
    </div>
  );
}
