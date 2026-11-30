import { describe, expect, it } from "vitest";
import { ADVENT_DAYS, adventDoors, adventProgress, adventYear, DOOR_ORDER } from "./advent";
import type { DailyType } from "./schema";

/** A puzzle on every day of December 2026, types made up: the calendar never looks at them. */
const puzzles = Array.from({ length: 31 }, (_, i) => ({
  id: `p-${i + 1}`,
  date: `2026-12-${String(i + 1).padStart(2, "0")}`,
  type: (["who-am-i", "verse-wordle", "verse-detective", "connections"] as const)[i % 4] as DailyType,
}));

const stateOf = (today: string, played: string[] = [], list = puzzles) =>
  Object.fromEntries(adventDoors(list, new Set(played), today).map((door) => [door.day, door.state]));

describe("adventDoors", () => {
  it("has 25 doors, December 1 to 25, in order", () => {
    const doors = adventDoors(puzzles, new Set(), "2026-12-10");
    expect(doors).toHaveLength(ADVENT_DAYS);
    expect(doors[0].date).toBe("2026-12-01");
    expect(doors[24].date).toBe("2026-12-25");
  });

  it("locks every door before December 1", () => {
    expect(Object.values(stateOf("2026-11-30")).every((state) => state === "locked")).toBe(true);
    expect(adventDoors(puzzles, new Set(), "2026-11-30").every((door) => !door.puzzle)).toBe(true);
  });

  it("marks today's door, opens past doors, and locks future ones", () => {
    const states = stateOf("2026-12-10", ["2026-12-03", "2026-12-08"]);
    expect(states[10]).toBe("today");
    expect(states[3]).toBe("played");
    expect(states[8]).toBe("played");
    expect(states[1]).toBe("open");
    expect(states[9]).toBe("open");
    expect(states[11]).toBe("locked");
    expect(states[25]).toBe("locked");
  });

  it("shows today's door as played once it's done, still marked as today", () => {
    const door = adventDoors(puzzles, new Set(["2026-12-10"]), "2026-12-10")[9];
    expect(door).toMatchObject({ state: "played", isToday: true });
  });

  it("never gives a locked door its puzzle", () => {
    for (const door of adventDoors(puzzles, new Set(), "2026-12-10")) {
      expect(!!door.puzzle).toBe(door.state !== "locked" && door.state !== "empty");
    }
  });

  it("reads each door's puzzle by date, so changed content is followed", () => {
    const moved = puzzles.map((puzzle) => (puzzle.date === "2026-12-05" ? { ...puzzle, id: "replacement", type: "verse-wordle" as DailyType } : puzzle));
    const door = adventDoors(moved, new Set(), "2026-12-10")[4];
    expect(door.puzzle).toMatchObject({ id: "replacement", type: "verse-wordle" });
  });

  it("keeps a past door shut when its date has no puzzle", () => {
    expect(stateOf("2026-12-10", [], puzzles.filter((puzzle) => puzzle.date !== "2026-12-04"))[4]).toBe("empty");
  });

  it("leaves every door open after Christmas and into the new year, for practice", () => {
    for (const today of ["2026-12-26", "2027-01-06", "2027-03-01"]) {
      const states = Object.values(stateOf(today, ["2026-12-25"]));
      expect(states.filter((state) => state === "open")).toHaveLength(24);
      expect(states.filter((state) => state === "played")).toHaveLength(1);
    }
  });
});

describe("adventYear and adventProgress", () => {
  it("shows this year's calendar from November, last year's before", () => {
    expect(adventYear("2026-11-01")).toBe(2026);
    expect(adventYear("2026-12-31")).toBe(2026);
    expect(adventYear("2027-01-06")).toBe(2026);
    expect(adventYear("2027-10-31")).toBe(2026);
  });

  it("counts down, then counts the days, then is done", () => {
    expect(adventProgress("2026-11-30")).toEqual({ phase: "before", daysToGo: 1 });
    expect(adventProgress("2026-11-20")).toEqual({ phase: "before", daysToGo: 11 });
    expect(adventProgress("2026-12-01")).toEqual({ phase: "during", day: 1 });
    expect(adventProgress("2026-12-25")).toEqual({ phase: "during", day: 25 });
    expect(adventProgress("2026-12-26")).toEqual({ phase: "after" });
    expect(adventProgress("2027-01-05")).toEqual({ phase: "after" });
  });
});

describe("DOOR_ORDER", () => {
  it("hangs doors 1 to 24 once each (25 is placed on its own)", () => {
    expect([...DOOR_ORDER].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });

  it("never hangs two consecutive doors side by side", () => {
    for (let i = 1; i < DOOR_ORDER.length; i++) expect(Math.abs(DOOR_ORDER[i] - DOOR_ORDER[i - 1])).toBeGreaterThan(1);
  });
});
