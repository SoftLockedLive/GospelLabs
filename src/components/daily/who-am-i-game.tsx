"use client";

/**
 * Who am I?: clues open one at a time, hardest first, each one a verse.
 * Guess whenever you think you know; a wrong guess opens the next clue.
 */
import { ArrowDown, ChevronDown, X } from "lucide-react";
import { useRef, useState } from "react";
import { VerseText } from "@/components/study/shared/source-card";
import { Button } from "@/components/ui/button";
import type { WhoAmIPuzzle } from "@/domain/daily/schema";
import { cluesOpen, guessWhoAmI, hasMoreClues, openNextClue, startWhoAmI, whoAmIQuestion, type PuzzleOutcome, type WhoAmIState } from "@/domain/daily/who-am-i";
import { choiceOptions } from "@/domain/study/activities/choice";
import { cn } from "@/lib/cn";
import { ClueDots } from "./marks";
import { RevealButton } from "./reveal-button";
import { useReportProgress } from "./use-progress";

interface WhoAmIGameProps {
  puzzle: WhoAmIPuzzle;
  /** `state` is as it was when solved, or just before the answer was shown. */
  onFinish: (state: WhoAmIState, outcome: PuzzleOutcome) => void;
  /** Today's puzzle: "Show me the answer" asks once more, since it ends the day's puzzle. */
  confirmReveal?: boolean;
  /** Called on every move (a guess, a clue, a letter), so the page can keep this puzzle's date. */
  onMove?: () => void;
  /** Where a half-played game stood (4.6): it carries on from here. */
  initialState?: WhoAmIState;
  /** Called with the state after every move that changed it, while the game is still going. */
  onProgress?: (state: WhoAmIState) => void;
}

export function WhoAmIGame({ puzzle, onFinish, confirmReveal = false, onMove, initialState, onProgress }: WhoAmIGameProps) {
  const [state, setState] = useState<WhoAmIState>(() => initialState ?? startWhoAmI(puzzle));
  useReportProgress(state, onProgress);
  // A resumed game shows each wrong guess's feedback again.
  const [feedback, setFeedback] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (initialState?.answer ?? []).flatMap((id) => {
        const message = guessWhoAmI(puzzle, { examined: [], answer: [] }, id).feedback;
        return message ? [[id, message]] : [];
      }),
    ),
  );
  const [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const finished = useRef(false);
  const { clues } = puzzle.content;
  const sources = new Map(puzzle.sources.map((source) => [source.id, source]));
  const options = choiceOptions(whoAmIQuestion(puzzle), `daily:${puzzle.id}`);
  const opened = cluesOpen(state);
  const more = hasMoreClues(puzzle, state);

  function finish(next: WhoAmIState, outcome: PuzzleOutcome) {
    if (finished.current) return;
    finished.current = true;
    onFinish(next, outcome);
  }

  function guess(optionId: string) {
    onMove?.();
    const result = guessWhoAmI(puzzle, state, optionId);
    setState(result.state);
    if (result.correct) {
      setMessage("You found it.");
      finish(result.state, "solved");
      return;
    }
    if (result.feedback) setFeedback((current) => ({ ...current, [optionId]: result.feedback! }));
    setMessage(cluesOpen(result.state) > opened ? `Not quite. Clue ${cluesOpen(result.state)} is open.` : "Not quite. Try another.");
  }

  return (
    <div className="flex flex-col gap-7">
      <section aria-labelledby="clues-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="clues-heading" className="text-heading text-fg">
            {puzzle.content.prompt}
          </h2>
          <ClueDots used={opened} total={clues.length} label={`${opened} of ${clues.length} clues open`} />
        </div>
        <ol className="flex flex-col divide-y divide-line border-y border-line">
          {clues.slice(0, opened).map((clue, index) => {
            const source = sources.get(clue.sourceId);
            if (!source) return null;
            // Earlier clues fold to one line when a new one opens, so the answers don't move far down the page.
            const latest = index === opened - 1;
            const open = latest || expanded.has(clue.id) || !!state.outcome;
            return (
              <li key={clue.id} className={cn("flex flex-col gap-2", open ? "py-4" : "py-2", latest && index > 0 && "motion-reveal")} aria-label={`Clue ${index + 1}`}>
                {open ? (
                  <>
                    <p className="flex items-center justify-between gap-3 scripture-caps text-muted">
                      <span>
                        <span className="sr-only">Clue {index + 1}, </span>
                        {source.label}
                      </span>
                      {!latest && !state.outcome && (
                        <button type="button" aria-expanded className="min-h-11 px-2 font-sans text-sm font-semibold tracking-normal normal-case text-accent hover:text-accent-strong" onClick={() => toggle(clue.id)}>
                          Hide
                        </button>
                      )}
                    </p>
                    {clue.lead && <p className="headnote text-muted italic">{clue.lead}</p>}
                    <VerseText source={source} size="lg" />
                  </>
                ) : (
                  <button type="button" aria-expanded={false} onClick={() => toggle(clue.id)} className="flex min-h-11 w-full items-center gap-3 text-left hover:bg-surface-raised">
                    <span className="shrink-0 scripture-caps text-muted">
                      <span className="sr-only">Clue {index + 1}, </span>
                      {source.label}
                    </span>
                    <span aria-hidden className="min-w-0 flex-1 truncate font-serif text-muted">
                      {clue.lead ?? ""} {(source.verses ?? []).map((verse) => verse.text).join(" ")}
                    </span>
                    <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
                    <span className="sr-only">Show this clue again</span>
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="guess-heading" className="flex flex-col gap-3">
        <h2 id="guess-heading" className="kicker text-muted">
          Your answer
        </h2>
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {options.map((option) => {
            const wrong = state.answer.includes(option.id);
            return (
              <li key={option.id} className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => guess(option.id)}
                  disabled={wrong || !!state.outcome}
                  aria-describedby={feedback[option.id] ? `${puzzle.id}-${option.id}-feedback` : undefined}
                  className={cn(
                    "motion-press flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left text-base font-semibold",
                    wrong ? "border-line bg-surface-sunken text-subtle line-through" : "border-line-strong bg-surface text-fg hover:border-fg/60 hover:bg-surface-raised",
                  )}
                >
                  <span>{option.text}</span>
                  {wrong && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium no-underline">
                      <X aria-hidden className="size-4" />
                      Not this one
                    </span>
                  )}
                </button>
                {feedback[option.id] && (
                  <p id={`${puzzle.id}-${option.id}-feedback`} className="motion-reveal px-1 text-sm leading-relaxed text-muted">
                    {feedback[option.id]}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <p aria-live="polite" className="min-h-6 text-[0.9375rem] font-medium text-fg">
          {message}
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {more && (
          <Button variant="secondary" onClick={() => {
              onMove?.();
              setState(openNextClue(puzzle, state));
            }}>
            <ArrowDown aria-hidden />
            Next clue
          </Button>
        )}
        <RevealButton confirm={confirmReveal} onReveal={() => finish(state, "revealed")} className="ml-auto" />
      </div>
    </div>
  );
}

