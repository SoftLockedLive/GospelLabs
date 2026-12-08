"use client";

/**
 * The welcome for someone new to Gospel Labs, on the dashboard just after today's puzzle until they dismiss it:
 * one line with "Take a tour" (audit 2026-11-30: it was a card with a theme picker between the puzzle and
 * Connect). The choice of look is the tour's last step, and is always in Settings › Appearance.
 * Returning learners never see it; they get What's new instead (see whats-new.tsx, which decides who is new).
 * It also steps aside, without being dismissed, once this device has any daily puzzle result or guided-study
 * progress (persona pass 2026-11-30: a day-10 learner who never tapped × still had it).
 */
import { X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { readWelcome, setWelcome, subscribeToReleaseState } from "@/lib/release-state";
import { useDailyResults, useStudyProgressList } from "@/persistence/study-hooks";
import { TourDialog } from "./tour-dialog";
import { cn } from "@/lib/cn";

export function WelcomeCard({ className }: { className?: string }) {
  const welcome = useSyncExternalStore(subscribeToReleaseState, readWelcome, () => null);
  const [tour, setTour] = useState(false);
  const daily = useDailyResults();
  const progress = useStudyProgressList();
  // Shown only once both are known to be empty, so it never flashes up for someone returning.
  const started =
    daily.status !== "ready" || progress.status !== "ready" || daily.value.records.length > 0 || progress.value.records.length > 0;

  if (welcome !== "pending" || started) return null;

  const done = () => {
    setWelcome("done");
    // The card, and the button that was used, are about to go: keep keyboard and screen-reader users on the
    // page by moving focus to its heading instead of letting it fall back to the document. Focusing it also
    // scrolls back up to the first study and its Start button.
    requestAnimationFrame(() => {
      const heading = document.getElementById("dashboard-title");
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus();
    });
  };

  return (
    <section aria-labelledby="welcome-heading" className={cn("motion-reveal sticky-note flex max-w-sm items-center gap-1 py-0.5 pr-1 pl-4 [rotate:0.5deg]", className)}>
      <h2 id="welcome-heading" className="min-w-0 flex-1 font-hand text-base font-semibold">
        Welcome to Gospel Labs
      </h2>
      <button type="button" className="motion-press inline-flex min-h-11 items-center rounded-lg px-3 font-semibold underline decoration-[1.5px] underline-offset-4" onClick={() => setTour(true)}>
        Take a tour
      </button>
      <button
        type="button"
        aria-label="Close the welcome"
        onClick={done}
        className="flex size-11 shrink-0 items-center justify-center rounded-lg text-note-fg/80 hover:text-note-fg"
      >
        <X aria-hidden className="size-4" />
      </button>

      <TourDialog open={tour} onClose={() => setTour(false)} onFinish={done} withLook />
    </section>
  );
}
