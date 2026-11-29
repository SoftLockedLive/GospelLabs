"use client";

/**
 * Missing word: the verse is the clue. Type a five-letter guess on the
 * on-screen keyboard (or a real one); each letter is marked, and each wrong
 * guess opens one more verse of the passage around it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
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
  type WordleState,
} from "@/domain/daily/verse-wordle";
import type { PuzzleOutcome } from "@/domain/daily/who-am-i";
import { cn } from "@/lib/cn";
import { GuessGrid } from "./marks";
import { LetterKeyboard } from "./letter-keyboard";

interface VerseWordleGameProps {
  puzzle: VerseWordlePuzzle;
  onFinish: (state: WordleState, outcome: PuzzleOutcome) => void;
}

const REASONS = {
  "too-short": "Five letters, please.",
  repeated: "You’ve tried that word.",
  over: "",
} as const;

export function VerseWordleGame({ puzzle, onFinish }: VerseWordleGameProps) {
  const [state, setState] = useState<WordleState>(startWordle);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState("");
  const finished = useRef(false);
  const word = puzzle.answer.word;
  const source = puzzle.sources.find((item) => item.id === puzzle.content.sourceId);
  const open = new Set(openVerses(puzzle, state));
  const verses = (source?.verses ?? []).filter((verse) => open.has(verse.number));
  const left = MAX_GUESSES - state.guesses.length;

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
      setMessage(REASONS[result.reason]);
      return;
    }
    setState(result.state);
    setTyped("");
    if (result.correct) setMessage("You found it.");
    else if (result.state.outcome) setMessage("That was the last guess.");
    else setMessage(left - 1 === 1 ? "Not yet. One more verse is open, and one guess is left." : "Not yet. One more verse is open.");
    if (result.state.outcome) finish(result.state);
  }, [finish, left, puzzle, state, typed]);

  const type = useCallback((letter: string) => {
    setMessage("");
    setTyped((current) => normalizeGuess(current + letter));
  }, []);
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
    <div className="flex flex-col gap-6">
      <section aria-label="The passage" className="border-y border-line py-5">
        <div className="flex max-w-[34em] flex-col gap-3 font-serif text-[1.0625rem] leading-[1.8] text-fg sm:text-lg">
          {verses.map((verse) => (
            <p key={verse.number} data-verse={verse.number} className={cn(verse.number !== puzzle.content.verse && "motion-reveal text-muted")}>
              <b className="mr-1.5 text-[0.85em] font-bold">{verse.number}</b>
              {verse.number === puzzle.content.verse ? <BlankedText text={verse.text} word={word} typed={typed} /> : verse.text}
            </p>
          ))}
        </div>
      </section>

      <div className="flex flex-col items-center gap-3">
        <GuessGrid guesses={state.guesses.map((guess) => ({ guess, marks: markGuess(guess, word) }))} current={typed} rows={MAX_GUESSES} label="Your guesses" />
        <p className="text-sm text-muted">{left === 1 ? "1 guess left" : `${left} guesses left`}</p>
        <p aria-live="polite" className="min-h-6 text-center text-[0.9375rem] font-medium text-fg">
          {message}
        </p>
      </div>

      <LetterKeyboard marks={keyboardMarks(state.guesses, word)} onLetter={type} onEnter={enter} onBackspace={backspace} disabled={!!state.outcome} />

      <Button
        variant="ghost"
        className="self-center"
        onClick={() => {
          const next = revealWordle(state);
          setState(next);
          finish(next);
        }}
      >
        Show me the answer
      </Button>
    </div>
  );
}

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
