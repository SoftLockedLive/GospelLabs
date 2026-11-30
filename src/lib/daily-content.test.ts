import { describe, expect, it } from "vitest";
import { RAW_DAILY_PUZZLES, RAW_DAILY_SCHEDULE } from "@/content/daily";
import { scheduleGaps } from "@/domain/daily/rotation";
import { REVIEW_STATUSES } from "@/domain/review-status";
import { mentions } from "@/domain/daily/words";
import { DAILY_CONTENT, dailyContentIssues, keepGoingSteps } from "./daily-content";
import { keepGoing } from "@/domain/daily/keep-going";

/** How far ahead puzzles must be written, from the schedule's start date. */
const DAYS_WRITTEN_AHEAD = 92; // 2026-11-29 through 2027-02-28

describe("daily puzzle content", () => {
  it("is valid, with no problems across files", () => {
    expect(dailyContentIssues(RAW_DAILY_PUZZLES, RAW_DAILY_SCHEDULE).issues).toEqual([]);
  });

  it(`has a puzzle of the scheduled type on every one of the ${DAYS_WRITTEN_AHEAD} days from the start date`, () => {
    const { puzzles, schedule } = DAILY_CONTENT;
    expect(scheduleGaps(schedule, puzzles, schedule.startDate, DAYS_WRITTEN_AHEAD)).toEqual([]);
  });

  it("carries a review status on every puzzle", () => {
    for (const puzzle of DAILY_CONTENT.puzzles) expect(REVIEW_STATUSES).toContain(puzzle.reviewStatus);
  });

  it("never names the answer in a wrong option's feedback", () => {
    for (const puzzle of DAILY_CONTENT.puzzles) {
      if (puzzle.type !== "who-am-i") continue;
      for (const option of puzzle.content.options) {
        for (const name of puzzle.answer.names) {
          expect(mentions(option.feedback ?? "", name), `${puzzle.id} › ${option.id}`).toBe(false);
        }
      }
    }
  });

  it("offers a short published step to keep going after every puzzle", () => {
    const steps = keepGoingSteps();
    for (const puzzle of DAILY_CONTENT.puzzles) expect(keepGoing(puzzle, steps), puzzle.id).toBeDefined();
  });

  it("fails the build for a puzzle on the wrong day of the rotation", () => {
    const raw = structuredClone(RAW_DAILY_PUZZLES) as { puzzles: { date: string; type: string }[] };
    raw.puzzles.find((puzzle) => puzzle.type === "verse-wordle")!.date = "2026-12-01"; // a Tuesday (Verse detective), and taken
    const { issues } = dailyContentIssues(raw, RAW_DAILY_SCHEDULE);
    expect(issues.join("\n")).toMatch(/scheduled for verse-detective/);
    expect(issues.join("\n")).toMatch(/another puzzle is on 2026-12-01/);
  });
});
