import { describe, expect, it } from "vitest";
import { adventDoors } from "@/domain/daily/advent";
import { DAILY_CONTENT } from "./daily-content";

describe("the 2026 Advent calendar", () => {
  it("has a puzzle behind every door", () => {
    const doors = adventDoors(DAILY_CONTENT.puzzles, new Set(), "2026-12-26");
    expect(doors.filter((door) => door.state === "empty").map((door) => door.date)).toEqual([]);
  });
});
