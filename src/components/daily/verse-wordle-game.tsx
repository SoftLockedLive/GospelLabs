"use client";

/**
 * Mystery word: guess the five-letter word on the on-screen keyboard (or a real one); each letter is marked.
 * Stuck? The hint is the verse the word comes from, with the word hidden; after it, each wrong guess opens one
 * more verse around it. How the word points to Jesus Christ is on the result.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { VerseWordlePuzzle } from "@/domain/daily/schema";
import {
  blankedVerse,
  keyboardMarks,
  markGuess,
  MAX_GUESSES,
  normalizeGuess,
  openVerses,
  revealWordle,
  startWordle,
  submitGuess,
  WORD_LENGTH,
  type LetterMark,
  type WordleState,
} from "@/domain/daily/verse-wordle";
import type { PuzzleOutcome } from "@/domain/daily/who-am-i";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { shake } from "@/lib/shake";
import { GuessGrid } from "./marks";
import { RevealButton } from "./reveal-button";
import { useReportProgress } from "./use-progress";
import { LetterKeyboard } from "./letter-keyboard";

interface VerseWordleGameProps {
  puzzle: VerseWordlePuzzle;
  onFinish: (state: WordleState, outcome: PuzzleOutcome) => void;
  /** Today's puzzle: "Show me the answer" asks once more, since it ends the day's puzzle. */
  confirmReveal?: boolean;
  /** Called on every move (a guess, a clue, a letter), so the page can keep this puzzle's date. */
  onMove?: () => void;
  /** Where a half-played game stood (4.6): it carries on from here. */
  initialState?: WordleState;
  /** Called with the state after every move that changed it, while the game is still going. */
  onProgress?: (state: WordleState) => void;
}

const REASONS = {
  "too-short": "Five letters, please.",
  "not-a-word": "Not in the word list.",
  repeated: "You’ve tried that word.",
  over: "",
} as const;

export function VerseWordleGame({ puzzle, onFinish, confirmReveal = false, onMove, initialState, onProgress }: VerseWordleGameProps) {
  const [state, setState] = useState<WordleState>(() => initialState ?? startWordle());
  useReportProgress(state, onProgress);
  const [typed, setTyped] = useState("");
  const [hint, setHint] = useState(false);
  const [message, setMessage] = useState("");
  // The marks of the last guess in words, for screen readers only: the tiles and keys show them on screen.
  const [said, setSaid] = useState("");
  const finished = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const word = puzzle.answer.word;
  const source = puzzle.sources.find((item) => item.id === puzzle.content.sourceId);
  const open = new Set(openVerses(puzzle, state));
  const verses = (source?.verses ?? []).filter((verse) => open.has(verse.number));

  const finish = useCallback(
    (next: WordleState) => {
      if (finished.current || !next.outcome) return;
      finished.current = true;
      onFinish(next, next.outcome);
    },
    [onFinish],
  );

  const enter = useCallback(() => {
    const result = submitGuess(puzzle, state, typed);
    if (!result.ok) {
      setSaid("");
      setMessage(REASONS[result.reason]);
      // "No": the row being typed shakes its head.
      shake(grid.current?.querySelector("[data-current]") ?? grid.current);
      return;
    }
    onMove?.();
    setState(result.state);
    setTyped("");
    // Screen readers hear the marks too, briefly: "T right, R no, U elsewhere…".
    setSaid(`${describeMarks(result.state.guesses[result.state.guesses.length - 1], result.marks)}.`);
    if (result.correct) setMessage("You found it.");
    else if (result.state.outcome) setMessage("That was the last guess.");
    else setMessage("");
    if (result.state.outcome) finish(result.state);
  }, [finish, onMove, puzzle, state, typed]);

  const type = useCallback((letter: string) => {
    onMove?.();
    setMessage("");
    setSaid("");
    setTyped((current) => normalizeGuess(current + letter));
  }, [onMove]);
  const backspace = useCallback(() => setTyped((current) => current.slice(0, -1)), []);

  // A real keyboard types too, unless the learner is typing somewhere else.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || state.outcome) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "Enter") {
        // A focused button's own Enter press is a click; don't also submit.
        if (target?.closest("button, a")) return;
        event.preventDefault();
        enter();
      } else if (event.key === "Backspace") {
        event.preventDefault();
        backspace();
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        type(event.key);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [backspace, enter, state.outcome, type]);

  return (
    <div className="flex flex-col gap-5">
      {/* The board, on a square of graph paper like the puzzle page it came from. */}
      <div ref={grid} className="graph -mx-2 flex flex-col items-center gap-3 border-y border-line px-2 pt-5 pb-2">
        <GuessGrid
          guesses={state.guesses.map((guess) => ({ guess, marks: markGuess(guess, word) }))}
          current={typed}
          rows={MAX_GUESSES}
          label="Your guesses"
        />
        <p aria-live="polite" className="min-h-6 text-center text-[0.9375rem] font-medium text-fg">
          {said && <span className="sr-only">{said} </span>}
          <span>{message}</span>
        </p>
      </div>

      <LetterKeyboard marks={keyboardMarks(state.guesses, word)} onLetter={type} onEnter={enter} onBackspace={backspace} disabled={!!state.outcome} />

      {hint && (
        <section aria-label="Hint" className="border-y border-line py-5">
          <div className="flex max-w-[34em] flex-col gap-3 font-serif text-[1.0625rem] leading-[1.8] text-fg sm:text-lg">
            {verses.map((verse) => (
              <p key={verse.number} data-verse={verse.number} className={cn(verse.number !== puzzle.content.verse && "motion-reveal text-muted")}>
                <b className="mr-1.5 text-[0.85em] font-bold">{verse.number}</b>
                {verse.number === puzzle.content.verse ? <BlankedText text={verse.text} word={word} typed={typed} /> : verse.text}
              </p>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        {!hint && !state.outcome && (
          <Button
            variant="link"
            onClick={() => {
              onMove?.();
              setHint(true);
            }}
          >
            Hint
          </Button>
        )}
        <RevealButton
          confirm={confirmReveal}
                  onReveal={() => {
            const next = revealWordle(state);
            setState(next);
            finish(next);
          }}
        />
      </div>
    </div>
  );
}

const SHORT_MARKS: Record<LetterMark, string> = { correct: "right", present: "elsewhere", absent: "no" };

/** A guess's marks in a few words, for the live region: "T right, R no, U elsewhere, S right, T right". */
export const describeMarks = (guess: string, marks: readonly LetterMark[]) =>
  [...guess].map((letter, i) => `${letter.toUpperCase()} ${SHORT_MARKS[marks[i]]}`).join(", ");

/** The verse with the hidden word as five slots, filled in as the learner types. */
function BlankedText({ text, word, typed }: { text: string; word: string; typed: string }) {
  return (
    <>
      {blankedVerse(text, word).map((piece, index) =>
        piece.blank ? (
          <span key={index} role="img" aria-label={`missing word, ${WORD_LENGTH} letters`} className="mx-0.5 inline-flex translate-y-0.5 gap-0.5 align-baseline">
            {Array.from({ length: WORD_LENGTH }, (_, i) => (
              <span key={i} aria-hidden className="inline-flex h-[1.4em] w-[0.95em] items-end justify-center border-b-2 border-fg font-sans text-[0.8em] leading-none font-semibold uppercase">
                {typed[i] ?? ""}
              </span>
            ))}
          </span>
        ) : (
          <span key={index}>{piece.text}</span>
        ),
      )}
    </>
  );
}
