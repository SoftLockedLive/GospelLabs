"use client";

/**
 * Verse detective (4.5): a paraphrase in plain words, then the real passage with a few phrases marked. Tap the
 * one the paraphrase says; a wrong tap rules that phrase out. The phrases are chips in the puzzle's tint on a
 * solid base, like its tiles, and are keyboard buttons that wrap with the verse.
 */
import { Check, X } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import type { VerseDetectivePuzzle } from "@/domain/daily/schema";
import { markedVerse, revealDetective, ruledOutPhrases, startDetective, tapPhrase, tapsUsed, type DetectiveState } from "@/domain/daily/verse-detective";
import type { PuzzleOutcome } from "@/domain/daily/who-am-i";
import { cn } from "@/lib/cn";
import { ClueDots } from "./marks";
import { RevealButton } from "./reveal-button";
import { useReportProgress } from "./use-progress";

interface VerseDetectiveGameProps {
  puzzle: VerseDetectivePuzzle;
  onFinish: (state: DetectiveState, outcome: PuzzleOutcome) => void;
  /** Today's puzzle: "Show me the answer" asks once more, since it ends the day's puzzle. */
  confirmReveal?: boolean;
  /** Called on every move, so the page can keep this puzzle's date. */
  onMove?: () => void;
  /** Where a half-played game stood (4.6): it carries on from here. */
  initialState?: DetectiveState;
  /** Called with the state after every move that changed it, while the game is still going. */
  onProgress?: (state: DetectiveState) => void;
}

export function VerseDetectiveGame({ puzzle, onFinish, confirmReveal = false, onMove, initialState, onProgress }: VerseDetectiveGameProps) {
  const [state, setState] = useState<DetectiveState>(() => initialState ?? startDetective());
  useReportProgress(state, onProgress);
  const [message, setMessage] = useState("");
  const finished = useRef(false);
  const { phrases, paraphrase } = puzzle.content;
  const source = puzzle.sources.find((item) => item.id === puzzle.content.sourceId);
  const ruledOut = new Set(ruledOutPhrases(puzzle, state));
  const taps = tapsUsed(state);

  function finish(next: DetectiveState, outcome: PuzzleOutcome) {
    if (finished.current) return;
    finished.current = true;
    onFinish(next, outcome);
  }

  function tap(phraseId: string) {
    if (state.outcome) return;
    if (ruledOut.has(phraseId)) {
      setMessage("You’ve ruled that one out. Try another.");
      return;
    }
    onMove?.();
    const result = tapPhrase(puzzle, state, phraseId);
    setState(result.state);
    if (result.correct) {
      setMessage("You found it.");
      finish(result.state, "solved");
      return;
    }
    setMessage(result.feedback ? `Not this one. ${result.feedback}` : "Not this one.");
  }

  return (
    <div className="flex flex-col gap-7">
      <section aria-labelledby="paraphrase-heading" className="flex flex-col gap-2">
        <h2 id="paraphrase-heading" className="kicker text-muted">
          In other words
        </h2>
        <p className="max-w-[34em] font-serif text-xl leading-snug text-fg sm:text-[1.375rem]">{paraphrase}</p>
      </section>

      <section aria-labelledby="passage-heading" className="flex flex-col gap-3 border-y border-line py-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="passage-heading" className="scripture-caps text-muted">
            {source?.label}
          </h2>
          <ClueDots used={taps} total={phrases.length} label={`${taps} of ${phrases.length} phrases tapped`} />
        </div>
        <p className="text-sm text-muted">Tap the marked phrase that says it.</p>
        <div className="flex max-w-[34em] flex-col gap-3 font-serif text-[1.0625rem] leading-[1.85] text-fg sm:text-lg">
          {(source?.verses ?? []).map((verse) => (
            <p key={verse.number} data-verse={verse.number}>
              <b className="mr-1.5 text-[0.85em] font-bold">{verse.number}</b>
              {markedVerse(
                verse.text,
                phrases.filter((phrase) => phrase.verse === verse.number),
              ).map((piece, index) =>
                piece.phraseId ? (
                  <PhraseButton
                    key={index}
                    text={piece.text}
                    status={state.outcome === "solved" && piece.phraseId === puzzle.answer.phraseId ? "found" : ruledOut.has(piece.phraseId) ? "ruled-out" : "open"}
                    disabled={!!state.outcome}
                    onTap={() => tap(piece.phraseId!)}
                  />
                ) : (
                  <Fragment key={index}>{piece.text}</Fragment>
                ),
              )}
            </p>
          ))}
        </div>
      </section>

      <p aria-live="polite" className="min-h-6 text-[0.9375rem] font-medium text-fg">
        {message}
      </p>

      <RevealButton
        confirm={confirmReveal}
        className="self-start"
        onReveal={() => {
          const next = revealDetective(state);
          setState(next);
          finish(next, "revealed");
        }}
      />
    </div>
  );
}

type PhraseStatus = "open" | "ruled-out" | "found";

/** A marked phrase. A span, not a <button>, so a long phrase wraps with the verse like the rest of the text. */
function PhraseButton({ text, status, disabled, onTap }: { text: string; status: PhraseStatus; disabled: boolean; onTap: () => void }) {
  const inactive = disabled || status !== "open";
  return (
    <span
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={inactive || undefined}
      onClick={() => !disabled && onTap()}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!disabled) onTap();
      }}
      className={cn(
        // A marked phrase is a tappable chip that wraps with the verse: the puzzle's soft tint on a solid base
        // in its tint (the same shape as a tile's), darker while pressed.
        "rounded-md px-1 py-0.5 [box-decoration-break:clone] [-webkit-box-decoration-break:clone] select-none",
        status === "open" &&
          "cursor-pointer border-b-[3px] border-puzzle/70 bg-puzzle-soft transition-colors duration-150 [touch-action:manipulation] active:border-puzzle active:bg-puzzle/25 pointer-fine:hover:bg-puzzle/20",
        status === "ruled-out" && "text-subtle line-through decoration-line-strong decoration-1",
        status === "found" && "bg-highlight text-highlight-fg underline decoration-highlight-line decoration-2 underline-offset-[6px]",
      )}
    >
      {text}
      {status === "ruled-out" && (
        <>
          <X aria-hidden className="ml-0.5 inline size-3.5 align-[-0.1em]" />
          <span className="sr-only"> (not this one)</span>
        </>
      )}
      {status === "found" && (
        <>
          <Check aria-hidden className="ml-0.5 inline size-3.5 align-[-0.1em]" />
          <span className="sr-only"> (the one)</span>
        </>
      )}
    </span>
  );
}
