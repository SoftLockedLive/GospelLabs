/** Every shipped puzzle pack against the build's rules, plus the checks that keep packs apart from the daily puzzle. */
import { describe, expect, it } from "vitest";
import { REVIEW_STATUSES } from "@/domain/review-status";
import { PUZZLE_PACK_FILES } from "@/content/puzzle-packs";
import { answerKeys, checkPuzzlePacks, findPackPuzzle, solvedInPack, withSolvedPuzzle } from "@/domain/daily/packs";
import { DAILY_CONTENT } from "./daily-content";
import { PUZZLE_PACKS, puzzlePackIssues } from "./puzzle-packs";
import { STUDY_CONTENT } from "./study-content";

describe("shipped puzzle packs", () => {
  it("pass every check", () => {
    expect(puzzlePackIssues(PUZZLE_PACK_FILES).issues).toEqual([]);
  });

  it("are seven packs, Miracles of Jesus with seven puzzles and the rest with five, each with a review status", () => {
    expect(PUZZLE_PACKS.map((pack) => pack.puzzles.length)).toEqual([7, 5, 5, 5, 5, 5, 5]);
    for (const pack of PUZZLE_PACKS) {
      expect(REVIEW_STATUSES).toContain(pack.reviewStatus);
      for (const puzzle of pack.puzzles) expect(REVIEW_STATUSES).toContain(puzzle.reviewStatus);
    }
  });

  it("never reuse an upcoming daily puzzle's answer", () => {
    const upcoming = new Set(DAILY_CONTENT.puzzles.filter((puzzle) => puzzle.date >= "2026-11-29").flatMap(answerKeys));
    for (const pack of PUZZLE_PACKS) for (const puzzle of pack.puzzles) for (const key of answerKeys(puzzle)) expect(upcoming.has(key), `${puzzle.id}: ${key}`).toBe(false);
  });
});

describe("pack checks", () => {
  const [pack] = PUZZLE_PACKS;
  const raw = PUZZLE_PACK_FILES[pack.id] as { puzzles: Record<string, unknown>[] };

  it("refuse a puzzle whose answer is a daily puzzle's", () => {
    const wordle = pack.puzzles.find((puzzle) => puzzle.type === "verse-wordle")!;
    const daily = DAILY_CONTENT.puzzles.find((puzzle) => puzzle.type === "verse-wordle")!;
    const clashing = { ...daily, answer: { word: wordle.type === "verse-wordle" ? wordle.answer.word : "" } } as typeof daily;
    const context = { passages: new Set<string>(), sessions: new Set(["jesus-wept", "lord-save-me", "tarry-a-little-longer"]), concepts: new Set(STUDY_CONTENT.concepts.keys()), sources: new Map() };
    expect(checkPuzzlePacks({ [pack.id]: raw }, [clashing], context).issues.join("\n")).toMatch(/also the daily puzzle/);
    expect(checkPuzzlePacks({ [pack.id]: raw }, [daily], context).issues).toEqual([]);
  });

  it("refuse a puzzle id a daily puzzle uses, and a file named for another id", () => {
    const copy = structuredClone(raw);
    copy.puzzles[0] = { ...copy.puzzles[0], id: DAILY_CONTENT.puzzles[0].id };
    expect(puzzlePackIssues({ [pack.id]: copy }).issues.join("\n")).toMatch(/a daily puzzle has this id/);
    expect(puzzlePackIssues({ "other-name": raw }).issues.join("\n")).toMatch(/must match the file name/);
  });

  it("refuse source ids that don't start with pack-", () => {
    const copy = structuredClone(raw) as { puzzles: { sources: { id: string }[] }[] };
    copy.puzzles[0].sources[0].id = "daily-something";
    expect(puzzlePackIssues({ [pack.id]: copy }).issues.join("\n")).toMatch(/start with "pack-"/);
  });
});

describe("pack progress", () => {
  const [pack] = PUZZLE_PACKS;
  it("records each solved puzzle once, and counts only puzzles still in the pack", () => {
    const now = "2026-12-01T10:00:00.000Z";
    const first = withSolvedPuzzle(undefined, pack.id, pack.puzzles[0].id, now);
    expect(first).toMatchObject({ id: `puzzle-pack:${pack.id}`, kind: "puzzle-pack", contentId: pack.id, completedActivities: [pack.puzzles[0].id] });
    expect(withSolvedPuzzle(first, pack.id, pack.puzzles[0].id, "2026-12-02T10:00:00.000Z")).toBe(first);
    const more = withSolvedPuzzle({ ...first, completedActivities: [...first.completedActivities, "retired-puzzle"] }, pack.id, pack.puzzles[1].id, now);
    expect(solvedInPack(more, pack)).toEqual([pack.puzzles[0].id, pack.puzzles[1].id]);
    expect(solvedInPack(undefined, pack)).toEqual([]);
  });

  it("finds a puzzle's pack by the puzzle's id", () => {
    expect(findPackPuzzle(PUZZLE_PACKS, pack.puzzles[2].id)?.pack.id).toBe(pack.id);
    expect(findPackPuzzle(PUZZLE_PACKS, "nope")).toBeUndefined();
  });
});
