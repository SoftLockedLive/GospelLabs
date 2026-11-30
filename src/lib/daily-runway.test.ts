/**
 * The runway alarm (4.6): fails when fewer than RUNWAY_DAYS dated puzzle days are written after today, the
 * real current date on this machine (not the calendar's start date). scripts/deploy.sh runs the tests
 * before uploading, so a calendar about to run out stops the deploy until more days are written. With the
 * calendar ending 2027-01-31, it starts failing on 2027-01-11. For a deliberate hotfix deploy before more days
 * are written, `SKIP_RUNWAY=1 npm run deploy` skips this one check (every other test still runs).
 */
import { describe, expect, it } from "vitest";
import { addDays, localDateKey } from "@/domain/daily/date";
import { runwayDays, RUNWAY_DAYS } from "@/domain/daily/rotation";
import { DAILY_CONTENT } from "./daily-content";

describe("daily puzzle runway", () => {
  it.skipIf(process.env.SKIP_RUNWAY === "1")(`has at least ${RUNWAY_DAYS} puzzle days written after today`, () => {
    const today = localDateKey(new Date());
    const ahead = runwayDays(DAILY_CONTENT.puzzles, today);
    const last = DAILY_CONTENT.puzzles.map((puzzle) => puzzle.date).sort().at(-1);
    expect(
      ahead,
      `Only ${ahead} puzzle day${ahead === 1 ? "" : "s"} written after today (${today}); the calendar ends ${last}. Write at least ${RUNWAY_DAYS} days ahead before deploying.`,
    ).toBeGreaterThanOrEqual(RUNWAY_DAYS);
  });

  it("counts dated days after today only, each date once", () => {
    const puzzles = ["2027-01-09", "2027-01-10", "2027-01-11", "2027-01-11", "2027-01-31"].map((date) => ({ date }));
    expect(runwayDays(puzzles, "2027-01-10")).toBe(2);
    expect(runwayDays(puzzles, "2027-01-31")).toBe(0);
    expect(runwayDays(puzzles, "2027-01-01")).toBe(4);
  });

  it("starts failing about three weeks before the real calendar ends", () => {
    const last = DAILY_CONTENT.puzzles.map((puzzle) => puzzle.date).sort().at(-1)!;
    // Every day is written through the last date, so the alarm goes off RUNWAY_DAYS days before it.
    expect(runwayDays(DAILY_CONTENT.puzzles, addDays(last, -RUNWAY_DAYS))).toBe(RUNWAY_DAYS);
    expect(runwayDays(DAILY_CONTENT.puzzles, addDays(last, -RUNWAY_DAYS + 1))).toBe(RUNWAY_DAYS - 1);
  });
});
