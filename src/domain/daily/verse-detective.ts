/**
 * Verse detective (4.5): the checker. A paraphrase says one thing in plain words; the passage below has a few
 * phrases marked, and the learner taps the one the paraphrase says. A wrong tap rules that phrase out (with its
 * feedback, if it has one). The reward is needing fewer taps, shown as dots, never as a score. This is the
 * tap-the-phrase mechanic of See Christ (3.3), turned into a search.
 */
import type { VerseDetectivePuzzle } from "./schema";
import type { PuzzleOutcome } from "./who-am-i";

export interface DetectiveState {
  /** Phrases tapped, in order (the last one is the answer once it's solved). */
  tapped: string[];
  outcome?: PuzzleOutcome;
}

export const startDetective = (): DetectiveState => ({ tapped: [] });

export const answerPhrase = (puzzle: VerseDetectivePuzzle) => puzzle.content.phrases.find((phrase) => phrase.id === puzzle.answer.phraseId)!;

export interface TapResult {
  state: DetectiveState;
  correct: boolean;
  /** The tapped phrase's feedback, for a wrong tap. */
  feedback?: string;
}

/** A tap. Right: solved. Wrong: that phrase is ruled out. Tapping a ruled-out phrase, or after the end, changes nothing. */
export function tapPhrase(puzzle: VerseDetectivePuzzle, state: DetectiveState, phraseId: string): TapResult {
  const phrase = puzzle.content.phrases.find((item) => item.id === phraseId);
  if (state.outcome || !phrase || state.tapped.includes(phraseId)) return { state, correct: state.outcome === "solved" };
  const tapped = [...state.tapped, phraseId];
  if (phraseId === puzzle.answer.phraseId) return { state: { tapped, outcome: "solved" }, correct: true };
  return { state: { tapped }, correct: false, feedback: phrase.feedback };
}

/** "Show me the answer". */
export const revealDetective = (state: DetectiveState): DetectiveState => ({ ...state, outcome: state.outcome ?? "revealed" });

/** Taps so far. */
export const tapsUsed = (state: DetectiveState) => state.tapped.length;

/** Phrases tapped that weren't the one. */
export const ruledOutPhrases = (puzzle: VerseDetectivePuzzle, state: DetectiveState) => state.tapped.filter((id) => id !== puzzle.answer.phraseId);

export interface VerseSegment {
  text: string;
  /** Set on a marked phrase. */
  phraseId?: string;
}

/** A verse in pieces, with each marked phrase (checked to be in the verse once, without overlaps) as its own piece. */
export function markedVerse(text: string, phrases: readonly { id: string; phrase: string }[]): VerseSegment[] {
  const marked = phrases
    .map((phrase) => ({ phrase, at: text.indexOf(phrase.phrase) }))
    .filter((item) => item.at >= 0)
    .sort((a, b) => a.at - b.at);
  const pieces: VerseSegment[] = [];
  let from = 0;
  for (const { phrase, at } of marked) {
    if (at < from) continue;
    if (at > from) pieces.push({ text: text.slice(from, at) });
    pieces.push({ text: phrase.phrase, phraseId: phrase.id });
    from = at + phrase.phrase.length;
  }
  if (from < text.length) pieces.push({ text: text.slice(from) });
  return pieces;
}
