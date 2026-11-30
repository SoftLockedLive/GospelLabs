import { describe, expect, it } from "vitest";
import { connectHref, todayMomentHref } from "./routes";

describe("today's path", () => {
  it("opens today's Connect moment, or the one the puzzle is paired with, marked as the day's path", () => {
    expect(todayMomentHref()).toBe("/connect?from=today");
    expect(todayMomentHref("jesus-wept")).toBe("/connect?session=jesus-wept&from=today");
    expect(connectHref("jesus-wept")).toBe("/connect?session=jesus-wept");
  });
});
