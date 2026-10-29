import { describe, expect, it } from "vitest";
import { earlierExplorations, hasChosenPreferences } from "./release-state";

describe("hasChosenPreferences", () => {
  it("doesn't count the Map's last-visit time, which opening the Map writes by itself", () => {
    expect(hasChosenPreferences(null)).toBe(false);
    expect(hasChosenPreferences(JSON.stringify({ lastMapVisit: "2026-10-26T21:00:00.000Z" }))).toBe(false);
    expect(hasChosenPreferences(JSON.stringify({ lastMapVisit: "2026-10-26T21:00:00.000Z", difficulty: "hard" }))).toBe(true);
    // Something stored that can't be read was still stored by 2.0 or later.
    expect(hasChosenPreferences("{")).toBe(true);
  });
});

describe("earlierExplorations", () => {
  it("doesn't count what the page being opened records by itself", () => {
    const loadedAt = Date.parse("2026-10-28T16:00:00.000Z");
    const before = { firstAt: "2026-10-27T09:00:00.000Z" };
    const thisVisit = { firstAt: "2026-10-28T16:00:01.000Z" };
    expect(earlierExplorations([thisVisit], loadedAt)).toBe(0);
    expect(earlierExplorations([before, thisVisit], loadedAt)).toBe(1);
  });
});
