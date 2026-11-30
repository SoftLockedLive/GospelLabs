"use client";

/**
 * The evidence for a study step. The step opens on its question, and the verses are the tool for answering it:
 *
 *   EvidenceDock   the activity's own passage, between the question and the answer controls. It starts open,
 *                  at every width, and scrolls on its own up to about two fifths of the screen. Below lg it's
 *                  pinned under the study bar, so the verses and the activity stay in view together on a phone;
 *                  on large screens, which have room for both, and on screens too short to share (a phone held
 *                  sideways), it stays in place so it never covers the controls. While it's pinned, the page's
 *                  scroll padding grows by its height (globals.css, `data-dock`), so a control reached with the
 *                  keyboard is never hidden under it. If the learner hides it, it stays hidden from step to step
 *                  (for this visit).
 *   StepMore       the step's introduction, its other sources, and its words, in one fold below the activity
 *                  ("More for this step"), one tap away.
 *
 * A hint or a wrong-answer note that names a verse opens it in whichever of these shows it, marked (`Shown`).
 */
import { BookOpen, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import type { Source } from "@/domain/study/content-schema";
import type { Cite } from "@/domain/study/references";
import { cn } from "@/lib/cn";
import { SourceCard } from "../shared/source-card";

/** A source (and verses) a hint opened. `n` changes each time, so opening the same verse again goes to it again. */
export interface Shown extends Cite {
  n: number;
}

// Open or closed, remembered across steps (a step's components are remounted for each step).
let dockOpen = true;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const setDockOpen = (open: boolean) => {
  dockOpen = open;
  for (const listener of listeners) listener();
};
/** Opens the dock (before showing a verse in it). */
export const openDock = () => setDockOpen(true);

/**
 * Brings a shown verse (or, with no verse, its source) into view and gives it focus: inside `scroller` when
 * given (the dock's panel; where it's pinned, the page stays where the learner is reading), and on the page
 * if it's still out of sight.
 */
function useShowVerse(shown: Shown | null, container: RefObject<HTMLElement | null>, scroller?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!shown) return;
    const card = container.current?.querySelector<HTMLElement>(`[data-source="${CSS.escape(shown.sourceId)}"]`);
    if (!card) return;
    const verse = shown.verses.length ? card.querySelector<HTMLElement>(`[data-verse="${shown.verses[0]}"]`) : null;
    const target = verse ?? card;
    const box = scroller?.current;
    if (box) box.scrollBy({ top: target.getBoundingClientRect().top - box.getBoundingClientRect().top - 12 });
    const { top, bottom } = target.getBoundingClientRect();
    if (!box || top < 0 || bottom > window.innerHeight) target.scrollIntoView({ block: "center" });
    if (!verse) card.tabIndex = -1;
    target.focus({ preventScroll: true });
  }, [shown, container, scroller]);
}

const shownIn = (shown: Shown | null | undefined, sources: readonly Source[]) =>
  shown && sources.some((source) => source.id === shown.sourceId) ? shown : null;

export function EvidenceDock({ sources, shown }: { sources: readonly Source[]; shown?: Shown | null }) {
  const open = useSyncExternalStore(subscribe, () => dockOpen, () => true);
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const mine = shownIn(shown, sources);
  useShowVerse(mine, panel, panel);
  if (sources.length === 0) return null;
  return (
    <section
      aria-label="Evidence"
      data-dock=""
      data-dock-open={open ? "" : undefined}
      className="sticky top-14 z-10 -mx-5 border-y border-line bg-canvas shadow-soft sm:-mx-6 lg:static lg:mx-0 lg:rounded-xl lg:border lg:shadow-none [@media(height<32rem)]:static [@media(height<32rem)]:shadow-none"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setDockOpen(!open)}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-5 text-left sm:px-6 lg:px-4"
      >
        <span className="flex items-center gap-2 text-base font-semibold text-fg">
          <BookOpen aria-hidden className="size-4 text-muted" />
          Evidence ({sources.length})
        </span>
        <span className="flex items-center gap-1 text-sm font-semibold text-accent">
          {open ? "Hide" : "Show"}
          <ChevronDown aria-hidden className={cn("size-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      <div
        ref={panel}
        id={panelId}
        hidden={!open}
        className="max-h-[40dvh] overflow-y-auto overscroll-contain border-t border-line px-5 pt-3 pb-4 sm:px-6 lg:px-4"
      >
        <SourceList sources={sources} shown={mine} />
      </div>
    </section>
  );
}

/** The step's introduction and its other sources, folded away until the learner wants them. */
export function StepMore({ intro, sources, shown, words }: { intro?: string; sources: readonly Source[]; shown?: Shown | null; words?: ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const mine = shownIn(shown, sources);
  const [open, setOpen] = useState(false);
  // A hint that names one of these sources opens the fold.
  const [opened, setOpened] = useState<Shown | null>(null);
  if (mine && mine !== opened) {
    setOpened(mine);
    setOpen(true);
  }
  useShowVerse(mine, list);
  if (!intro && sources.length === 0 && !words) return null;
  return (
    <div className="border-y border-line">
      <Fold summary="More for this step" open={open} onToggle={setOpen}>
        <div className="flex flex-col gap-6">
          {intro && (
            <section aria-label="Introduction">
              <p className="headnote text-muted">{intro}</p>
            </section>
          )}
          {sources.length > 0 && (
            <section aria-label="Also for this step" ref={list}>
              <SourceList sources={sources} shown={mine} />
            </section>
          )}
          {words}
        </div>
      </Fold>
    </div>
  );
}

function SourceList({ sources, shown }: { sources: readonly Source[]; shown: Shown | null }) {
  return (
    <div className="flex flex-col gap-3">
      {sources.map((source) => (
        <SourceCard key={source.id} source={source} headingLevel="h4" highlight={shown?.sourceId === source.id ? shown.verses : undefined} />
      ))}
    </div>
  );
}

/** Native <details>: keyboard operable, and announced as expanded or collapsed. Controlled when `open` is given. */
function Fold({ summary, children, open, onToggle }: { summary: string; children: ReactNode; open?: boolean; onToggle?: (open: boolean) => void }) {
  return (
    <details open={open} onToggle={onToggle && ((event) => onToggle(event.currentTarget.open))} className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-base font-semibold text-fg select-none hover:text-accent [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-subtle transition-transform group-open:rotate-180" />
      </summary>
      <div className="motion-reveal pb-4">{children}</div>
    </details>
  );
}
