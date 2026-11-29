/**
 * Who am I?: the checker. Clues open one at a time, hardest first. A guess
 * can be made at any point; a wrong guess opens the next clue. The reward is
 * needing fewer clues, shown as clue dots, never as a score.
 *
 * The state is a Follow the Clues response (activities/clue.ts): the clues
 * opened, in order, and the options guessed. Guesses are checked with the
 * shared choice checker, so a wrong guess gets that option's feedback.
 */
import type { ChoiceQuestion } from "../study/content-schema";
import { checkChoice } from "../study/activities/choice";
import { examineClue } from "../study/activities/clue";
import type { ClueResponse } from "../study/activities/types";
import type { WhoAmIPuzzle } from "./schema";

export type PuzzleOutcome = "solved" | "revealed";

export interface WhoAmIState extends ClueResponse {
  /** Set when the puzzle is over: found, or the answer was shown. */
  outcome?: PuzzleOutcome;
}

/** The puzzle's options as a choice question, for the shared checker. */
export const whoAmIQuestion = (puzzle: WhoAmIPuzzle): ChoiceQuestion => ({
  id: puzzle.id,
  prompt: puzzle.content.prompt,
  options: puzzle.content.options,
  correct: [puzzle.answer.optionId],
  multiple: false,
});

/** The first clue is open from the start. */
export const startWhoAmI = (puzzle: WhoAmIPuzzle): WhoAmIState => ({ examined: [puzzle.content.clues[0].id], answer: [] });

export const cluesOpen = (state: WhoAmIState) => state.examined.length;

export const hasMoreClues = (puzzle: WhoAmIPuzzle, state: WhoAmIState) => state.examined.length < puzzle.content.clues.length;

/** Opens the next clue, if there is one. */
export function openNextClue(puzzle: WhoAmIPuzzle, state: WhoAmIState): WhoAmIState {
  const next = puzzle.content.clues.find((clue) => !state.examined.includes(clue.id));
  return next ? { ...state, ...examineClue(state, next.id) } : state;
}

export interface GuessResult {
  state: WhoAmIState;
  correct: boolean;
  /** The guessed option's feedback, for a wrong guess. */
  feedback?: string;
}

/** A guess. Wrong: the option is ruled out and the next clue opens. Right: the puzzle is solved. */
export function guessWhoAmI(puzzle: WhoAmIPuzzle, state: WhoAmIState, optionId: string): GuessResult {
  if (state.outcome || state.answer.includes(optionId)) return { state, correct: state.outcome === "solved" };
  const check = checkChoice(whoAmIQuestion(puzzle), [optionId]);
  const guessed = { ...state, answer: [...state.answer, optionId] };
  if (check.correct) return { state: { ...guessed, outcome: "solved" }, correct: true };
  return { state: openNextClue(puzzle, guessed), correct: false, feedback: check.feedback[0]?.message };
}

/** "Show me the answer": every clue opens and the answer is shown. */
export function revealWhoAmI(puzzle: WhoAmIPuzzle, state: WhoAmIState): WhoAmIState {
  return { ...state, examined: puzzle.content.clues.map((clue) => clue.id), outcome: state.outcome ?? "revealed" };
}

/** Options guessed wrong so far. */
export const ruledOut = (puzzle: WhoAmIPuzzle, state: WhoAmIState) => state.answer.filter((id) => id !== puzzle.answer.optionId);

export const answerOption = (puzzle: WhoAmIPuzzle) => puzzle.content.options.find((option) => option.id === puzzle.answer.optionId)!;
