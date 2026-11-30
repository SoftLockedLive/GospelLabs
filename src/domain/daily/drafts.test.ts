/**
 * Half-played puzzles (4.6): a draft carries on only as an unfinished game of the very same puzzle, for every
 * type, and Home's "Continue · …" words. Also the daily page's link rule (requestedDate) and the shared
 * link, which opens the sharer's own date.
 */
import { describe, expect, it } from "vitest";
import { DAILY_CONTENT } from "@/lib/daily-content";
import { dailyHref } from "@/lib/routes";
import { checkGroup, startConnections, tileOrder } from "./connections";
import { dailyDraftId, draftProgressWords, packDraftId, puzzleDraft, restoreProgress, type PuzzleProgress } from "./drafts";
import { requestedDate } from "./rotation";
import type { ConnectionsPuzzle, DailyPuzzle, Puzzle, VerseDetectivePuzzle, VerseWordlePuzzle, WhoAmIPuzzle } from "./schema";
import { shareText } from "./share";
import { startDetective, tapPhrase } from "./verse-detective";
import { MAX_GUESSES, startWordle, submitGuess } from "./verse-wordle";
import { guessWhoAmI, openNextClue, startWhoAmI } from "./who-am-i";

const ofType = <T extends DailyPuzzle>(type: T["type"]) => {
  const puzzle = DAILY_CONTENT.puzzles.find((item) => item.type === type);
  if (!puzzle) throw new Error(`No ${type} puzzle`);
  return puzzle as T;
};
const whoAmI = ofType<WhoAmIPuzzle & DailyPuzzle>("who-am-i");
const wordle = ofType<VerseWordlePuzzle & DailyPuzzle>("verse-wordle");
const detective = ofType<VerseDetectivePuzzle & DailyPuzzle>("verse-detective");
const groups = ofType<ConnectionsPuzzle & DailyPuzzle>("connections");

const draftOf = (puzzle: Puzzle, state: PuzzleProgress, date = "2026-12-01") =>
  puzzleDraft({ id: dailyDraftId(date), kind: "daily", date, puzzle, startedAt: new Date("2026-12-01T10:00:00Z"), now: new Date("2026-12-01T10:05:00Z"), state });

/** States reached by real moves, through each type's checker. */
function played() {
  const wrongOption = whoAmI.content.options.find((option) => option.id !== whoAmI.answer.optionId)!;
  const who = guessWhoAmI(whoAmI, startWhoAmI(whoAmI), wrongOption.id).state;
  const wrongWord = ["stair", "house", "bread"].find((word) => word !== wordle.answer.word)!;
  const result = submitGuess(wordle, startWordle(), wrongWord);
  if (!result.ok) throw new Error("guess refused");
  const wrongPhrase = detective.content.phrases.find((phrase) => phrase.id !== detective.answer.phraseId)!;
  const det = tapPhrase(detective, startDetective(), wrongPhrase.id).state;
  const [first] = groups.answer.groups;
  const found = checkGroup(groups, startConnections(), first.tileIds);
  if (!found.ok) throw new Error("check refused");
  return { who, word: result.state, det, con: found.state };
}

describe("restoring a draft", () => {
  it("carries on every type from where it was left", () => {
    const { who, word, det, con } = played();
    expect(restoreProgress(whoAmI, draftOf(whoAmI, who))).toEqual({ examined: who.examined, answer: who.answer });
    expect(restoreProgress(wordle, draftOf(wordle, word))).toEqual({ guesses: word.guesses });
    expect(restoreProgress(detective, draftOf(detective, det))).toEqual({ tapped: det.tapped });
    expect(restoreProgress(groups, draftOf(groups, con))).toEqual({ found: con.found, tries: "g", missed: [] });
    // Opening a clue without guessing is a move too.
    const opened = openNextClue(whoAmI, startWhoAmI(whoAmI));
    expect(restoreProgress(whoAmI, draftOf(whoAmI, opened))).toEqual(opened);
  });

  it("never carries over to another puzzle, a damaged draft, or a newer version's", () => {
    const { word } = played();
    expect(restoreProgress(wordle, undefined)).toBeUndefined();
    expect(restoreProgress(wordle, { id: "x" })).toBeUndefined();
    expect(restoreProgress(wordle, { ...draftOf(wordle, word), puzzleId: "another" })).toBeUndefined();
    expect(restoreProgress(detective, { ...draftOf(wordle, word), puzzleId: detective.id })).toBeUndefined();
    expect(restoreProgress(wordle, { ...draftOf(wordle, word), dataVersion: 99 })).toBeUndefined();
  });

  it("never restores a finished game, or one that doesn't fit the puzzle's content", () => {
    // Solved, or out of guesses: a finished game isn't a draft.
    expect(restoreProgress(wordle, draftOf(wordle, { guesses: [wordle.answer.word] }))).toBeUndefined();
    const six = ["aaaaa", "bbbbb", "ccccc", "ddddd", "eeeee", "fffff"].slice(0, MAX_GUESSES);
    expect(restoreProgress(wordle, draftOf(wordle, { guesses: six }))).toBeUndefined();
    expect(restoreProgress(wordle, draftOf(wordle, { guesses: ["stair", "stair"] }))).toBeUndefined();
    expect(restoreProgress(whoAmI, draftOf(whoAmI, { examined: [whoAmI.content.clues[0].id], answer: [whoAmI.answer.optionId] }))).toBeUndefined();
    expect(restoreProgress(whoAmI, draftOf(whoAmI, { examined: ["gone"], answer: [] }))).toBeUndefined();
    expect(restoreProgress(detective, draftOf(detective, { tapped: [detective.answer.phraseId] }))).toBeUndefined();
    expect(restoreProgress(detective, draftOf(detective, { tapped: ["gone"] }))).toBeUndefined();
    const [a, b] = groups.answer.groups;
    // Two groups found means the third is too: over.
    expect(restoreProgress(groups, draftOf(groups, { found: [a.id, b.id], tries: "gg", missed: [] }))).toBeUndefined();
    // Three mistakes end it.
    const tiles = tileOrder(groups).map((tile) => tile.id);
    const misses = ["m", "m", "m"].map((_, i) => [tiles[i], tiles[i + 3], tiles[i + 6]].sort().join("+"));
    expect(restoreProgress(groups, draftOf(groups, { found: [], tries: "mmm", missed: misses }))).toBeUndefined();
    expect(restoreProgress(groups, draftOf(groups, { found: [], tries: "mm", missed: misses.slice(0, 2) }))).toEqual({ found: [], tries: "mm", missed: misses.slice(0, 2) });
    // The marks must agree with what's found and missed.
    expect(restoreProgress(groups, draftOf(groups, { found: [], tries: "g", missed: [] }))).toBeUndefined();
    expect(restoreProgress(groups, draftOf(groups, { found: [], tries: "m", missed: ["x+y+z"] }))).toBeUndefined();
  });
});

describe("Home's Continue words", () => {
  it("say how far the game got, per type", () => {
    const { who, word, det, con } = played();
    expect(draftProgressWords(draftOf(whoAmI, who), whoAmI)).toBe("clue 2");
    expect(draftProgressWords(draftOf(wordle, word), wordle)).toBe("1 guess");
    expect(draftProgressWords(draftOf(wordle, { guesses: ["stair", "house"] }), wordle)).toBe("2 guesses");
    expect(draftProgressWords(draftOf(detective, det), detective)).toBe("1 tap");
    expect(draftProgressWords(draftOf(groups, con), groups)).toBe("1 group found");
    expect(draftProgressWords(draftOf(groups, { found: [], tries: "mm", missed: ["a", "b"] }), groups)).toBe("2 mistakes");
  });

  it("are null for another puzzle's draft or a damaged one", () => {
    const { word } = played();
    expect(draftProgressWords(draftOf(wordle, word), { id: "another", type: "verse-wordle" })).toBeNull();
    expect(draftProgressWords({ id: "x" }, wordle)).toBeNull();
  });

  it("key drafts by date and by pack puzzle", () => {
    expect(dailyDraftId("2026-12-01")).toBe("daily:2026-12-01");
    expect(packDraftId("miracles", "lazarus")).toBe("pack:miracles:lazarus");
  });
});

describe("the daily page's link", () => {
  const puzzles = [
    { id: "a", date: "2026-11-29" },
    { id: "b", date: "2026-11-30" },
    { id: "c", date: "2026-12-01" },
  ];

  it("opens a past date or today's own date, by ?date= or ?puzzle=", () => {
    expect(requestedDate(puzzles, "2026-11-30", {})).toEqual({ date: "2026-11-30" });
    expect(requestedDate(puzzles, "2026-11-30", { date: "2026-11-29" })).toEqual({ date: "2026-11-29" });
    expect(requestedDate(puzzles, "2026-11-30", { date: "2026-11-30" })).toEqual({ date: "2026-11-30" });
    expect(requestedDate(puzzles, "2026-11-30", { puzzle: "a" })).toEqual({ date: "2026-11-29" });
    expect(requestedDate(puzzles, "2026-11-30", { date: "nonsense" })).toEqual({ date: "2026-11-30" });
  });

  it("never opens a puzzle dated after the reader's today (a sender a time zone ahead): it says when instead", () => {
    expect(requestedDate(puzzles, "2026-11-30", { date: "2026-12-01" })).toEqual({ date: "2026-11-30", later: "2026-12-01" });
    expect(requestedDate(puzzles, "2026-11-30", { puzzle: "c" })).toEqual({ date: "2026-11-30", later: "2026-12-01" });
    expect(requestedDate(puzzles, "2026-11-30", { date: "2026-12-20" })).toEqual({ date: "2026-11-30", later: "2026-12-20" });
  });

  it("is what a shared result links: the sharer's own puzzle date", () => {
    const url = `https://gospellabs.softlockedlive.com${dailyHref({ date: "2026-12-02" })}`;
    const text = shareText({ type: "verse-wordle", date: "2026-12-02", number: 4, outcome: "solved", marks: ["ccccc"], url });
    expect(text.split("\n").at(-1)).toBe("https://gospellabs.softlockedlive.com/daily?date=2026-12-02");
    expect(requestedDate(puzzles, "2026-12-02", { date: new URL(url).searchParams.get("date") })).toEqual({ date: "2026-12-02" });
  });
});
