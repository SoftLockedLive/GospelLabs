import { describe, expect, it } from "vitest";
import { isChristmasSeason } from "./season";

/** A local date and time (the test run uses TZ=UTC, but the check reads local fields, so any zone works). */
const local = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour);

describe("isChristmasSeason", () => {
  it("starts on December 1 and ends after January 6", () => {
    expect(isChristmasSeason(local(2026, 11, 30, 23))).toBe(false);
    expect(isChristmasSeason(local(2026, 12, 1, 0))).toBe(true);
    expect(isChristmasSeason(local(2026, 12, 25))).toBe(true);
    expect(isChristmasSeason(local(2026, 12, 31, 23))).toBe(true);
    expect(isChristmasSeason(local(2027, 1, 1, 0))).toBe(true);
    expect(isChristmasSeason(local(2027, 1, 6, 23))).toBe(true);
    expect(isChristmasSeason(local(2027, 1, 7, 0))).toBe(false);
  });

  it("is off the rest of the year, every year", () => {
    for (const [month, day] of [[2, 14], [4, 5], [7, 1], [10, 31], [11, 29]] as const) {
      expect(isChristmasSeason(local(2027, month, day)), `${month}/${day}`).toBe(false);
    }
    expect(isChristmasSeason(local(2030, 12, 10))).toBe(true);
  });

  it("follows the device's local date, not UTC", () => {
    // 2026-12-01T03:00Z is still November 30 in New York, so not yet the season there.
    const instant = new Date("2026-12-01T03:00:00Z");
    const newYork = new Date(instant.toLocaleString("en-US", { timeZone: "America/New_York" }));
    expect(isChristmasSeason(newYork)).toBe(false);
    expect(isChristmasSeason(instant)).toBe(true); // UTC
  });
});
