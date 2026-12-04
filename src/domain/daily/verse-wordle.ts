/**
 * Mystery word (type id "verse-wordle"): the checker. Six guesses at a
 * five-letter word; each guess must be a real word (word-list.ts), and marks
 * every letter as in the right spot, in the word but elsewhere, or not in the
 * word. The verse it comes from is the hint, and how the word points to Jesus
 * Christ comes after.
 */
import type { VerseWordlePuzzle } from "./schema";
import type { PuzzleOutcome } from "./who-am-i";
import { isWord } from "./word-list";
import { splitWord, verseTokens } from "./words";

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

export type LetterMark = "correct" | "present" | "absent";

/** Stored as one letter per mark: "cpaaa". */
export const MARK_CODES: Record<LetterMark, string> = { correct: "c", present: "p", absent: "a" };
const CODE_MARKS: Record<string, LetterMark> = { c: "correct", p: "present", a: "absent" };

export const encodeMarks = (marks: readonly LetterMark[]) => marks.map((mark) => MARK_CODES[mark]).join("");
export const decodeMarks = (codes: string): LetterMark[] => [...codes].map((code) => CODE_MARKS[code] ?? "absent");

/**
 * Marks a guess against the answer. A letter is "present" only as many times
 * as the answer has it still unmatched, so guessing "sweet" for "trust"
 * marks one s and one t, not every e.
 */
export function markGuess(guess: string, answer: string): LetterMark[] {
  const marks: LetterMark[] = Array.from({ length: guess.length }, () => "absent");
  const unmatched = new Map<string, number>();
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) marks[i] = "correct";
    else unmatched.set(answer[i], (unmatched.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < guess.length; i++) {
    if (marks[i] === "correct") continue;
    const left = unmatched.get(guess[i]) ?? 0;
    if (left > 0) {
      marks[i] = "present";
      unmatched.set(guess[i], left - 1);
    }
  }
  return marks;
}

/** What the player typed, as lowercase letters a–z only. */
export const normalizeGuess = (input: string) => input.toLowerCase().replace(/[^a-z]/g, "").slice(0, WORD_LENGTH);

export interface WordleState {
  /** Checked guesses, in order, lowercase. */
  guesses: string[];
  outcome?: PuzzleOutcome;
}

export const startWordle = (): WordleState => ({ guesses: [] });

export type SubmitResult =
  | { ok: true; state: WordleState; marks: LetterMark[]; correct: boolean }
  | { ok: false; reason: "too-short" | "not-a-word" | "repeated" | "over" };

export function submitGuess(puzzle: VerseWordlePuzzle, state: WordleState, input: string): SubmitResult {
  if (state.outcome || state.guesses.length >= MAX_GUESSES) return { ok: false, reason: "over" };
  const guess = normalizeGuess(input);
  if (guess.length < WORD_LENGTH) return { ok: false, reason: "too-short" };
  if (state.guesses.includes(guess)) return { ok: false, reason: "repeated" };
  if (guess !== puzzle.answer.word && !isWord(guess)) return { ok: false, reason: "not-a-word" };
  const marks = markGuess(guess, puzzle.answer.word);
  const correct = guess === puzzle.answer.word;
  const guesses = [...state.guesses, guess];
  const outcome = correct ? "solved" : guesses.length >= MAX_GUESSES ? "revealed" : undefined;
  return { ok: true, state: { guesses, ...(outcome ? { outcome } : {}) }, marks, correct };
}

/** "Show me the answer". */
export const revealWordle = (state: WordleState): WordleState => ({ ...state, outcome: state.outcome ?? "revealed" });

export const wrongGuesses = (puzzle: VerseWordlePuzzle, state: WordleState) => state.guesses.filter((guess) => guess !== puzzle.answer.word).length;

/** Verses of the passage open now: the puzzle's verse, plus one more per wrong guess (all of them once it's over). In verse order. */
export function openVerses(puzzle: VerseWordlePuzzle, state: WordleState): number[] {
  const { verse, reveal } = puzzle.content;
  const opened = state.outcome ? reveal : reveal.slice(0, wrongGuesses(puzzle, state));
  return [verse, ...opened].sort((a, b) => a - b);
}

/** The best mark each letter has had so far, for the on-screen keyboard. */
export function keyboardMarks(guesses: readonly string[], answer: string): Map<string, LetterMark> {
  const rank: Record<LetterMark, number> = { absent: 0, present: 1, correct: 2 };
  const best = new Map<string, LetterMark>();
  for (const guess of guesses) {
    markGuess(guess, answer).forEach((mark, i) => {
      const current = best.get(guess[i]);
      if (!current || rank[mark] > rank[current]) best.set(guess[i], mark);
    });
  }
  return best;
}

export interface VersePiece {
  text: string;
  /** True for the hidden word. */
  blank?: boolean;
}

/** The verse in pieces, with the hidden word (every time it appears) as a blank. Punctuation around it stays. */
export function blankedVerse(text: string, word: string): VersePiece[] {
  const pieces: VersePiece[] = [];
  const push = (piece: VersePiece) => {
    const last = pieces[pieces.length - 1];
    if (last && !last.blank && !piece.blank) last.text += piece.text;
    else if (piece.text || piece.blank) pieces.push(piece);
  };
  for (const token of verseTokens(text)) {
    if (token.letters !== word) {
      push({ text: token.text });
      continue;
    }
    const [before, letters, after] = splitWord(token.text);
    push({ text: before });
    push({ text: letters, blank: true });
    push({ text: after });
  }
  return pieces;
}
