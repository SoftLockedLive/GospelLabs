"use client";

/**
 * The game for a puzzle of any type, shared by the daily puzzle page and puzzle packs. Each game reports how it
 * went as a ResultDetail: what the result screen shows, and what today's result stores.
 */
import { mistakes } from "@/domain/daily/connections";
import type { ResultDetail } from "@/domain/daily/results";
import type { Puzzle } from "@/domain/daily/schema";
import { tapsUsed } from "@/domain/daily/verse-detective";
import { encodeMarks, markGuess } from "@/domain/daily/verse-wordle";
import { ConnectionsGame } from "./connections-game";
import { VerseDetectiveGame } from "./verse-detective-game";
import { VerseWordleGame } from "./verse-wordle-game";
import { WhoAmIGame } from "./who-am-i-game";

export interface PuzzleGameProps {
  puzzle: Puzzle;
  onFinish: (detail: ResultDetail) => void;
  /** Today's puzzle: "Show me the answer" asks once more, since it ends the day's puzzle. */
  confirmReveal?: boolean;
  /** Called on every move, so the page can keep this puzzle's date. */
  onMove?: () => void;
}

/** A short tap of the phone on a solve, where it can (never with motion turned off). */
function celebrate() {
  try {
    if (document.documentElement.dataset.motion === "off") return;
    navigator.vibrate?.(10);
  } catch {
    // Not supported, or blocked: the result screen is the moment.
  }
}

export function PuzzleGame({ puzzle, onFinish: report, confirmReveal, onMove }: PuzzleGameProps) {
  const shared = { confirmReveal, onMove };
  const onFinish = (detail: ResultDetail) => {
    if (detail.outcome === "solved") celebrate();
    report(detail);
  };
  switch (puzzle.type) {
    case "who-am-i":
      return (
        <WhoAmIGame
          {...shared}
          puzzle={puzzle}
          onFinish={(state, outcome) => onFinish({ outcome, cluesUsed: Math.max(1, state.examined.length), clueCount: puzzle.content.clues.length })}
        />
      );
    case "verse-wordle":
      return (
        <VerseWordleGame
          {...shared}
          puzzle={puzzle}
          onFinish={(state, outcome) =>
            onFinish({ outcome, guesses: state.guesses, marks: state.guesses.map((guess) => encodeMarks(markGuess(guess, puzzle.answer.word))) })
          }
        />
      );
    case "verse-detective":
      return (
        <VerseDetectiveGame
          {...shared}
          puzzle={puzzle}
          onFinish={(state, outcome) => onFinish({ outcome, tapsUsed: tapsUsed(state), phraseCount: puzzle.content.phrases.length })}
        />
      );
    case "connections":
      return <ConnectionsGame {...shared} puzzle={puzzle} onFinish={(state, outcome) => onFinish({ outcome, tries: state.tries, mistakes: mistakes(state) })} />;
  }
}
