"use client";

/**
 * The welcome for someone new to Gospel Labs, on the dashboard just after its opening card (so the first study
 * and its Start button stay on a phone's first screen) until they dismiss it: a short tour and a choice of look.
 * Returning learners never see it; they get What's new instead (see whats-new.tsx, which decides who is new).
 */
import { Compass, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { LookChoice } from "@/components/settings/theme-selector";
import { Button } from "@/components/ui/button";
import { readWelcome, setWelcome, subscribeToReleaseState } from "@/lib/release-state";
import { TourDialog } from "./tour-dialog";

export function WelcomeCard() {
  const welcome = useSyncExternalStore(subscribeToReleaseState, readWelcome, () => null);
  const [tour, setTour] = useState(false);

  if (welcome !== "pending") return null;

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
    <section aria-labelledby="welcome-heading" className="motion-reveal rounded-xl border border-line-strong bg-surface p-5 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="welcome-heading" className="font-serif text-2xl leading-snug text-fg">
            Welcome to Gospel Labs
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Study real gospel questions in the scriptures, and keep what you discover.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close the welcome"
          onClick={done}
          className="-mt-1 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-subtle hover:bg-surface-raised hover:text-fg"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <Button onClick={() => setTour(true)}>
          <Compass aria-hidden />
          Take a quick tour
        </Button>
        <Button variant="ghost" onClick={done}>
          Start studying
        </Button>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <LookChoice />
      </div>

      <TourDialog open={tour} onClose={() => setTour(false)} onFinish={done} />
    </section>
  );
}
