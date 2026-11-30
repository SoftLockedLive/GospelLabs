import { describe, expect, it } from "vitest";
import { ARTWORKS, ART_USES } from "./art";
import { ADVENT_ART, ADVENT_DOOR_DAYS, adventArtUse, adventArtwork, adventDoorArt } from "./advent-art";

describe("the Advent paintings", () => {
  it("gives every door a painting that's in art.json", () => {
    expect(ADVENT_DOOR_DAYS).toEqual(Array.from({ length: 25 }, (_, index) => index + 1));
    for (const day of ADVENT_DOOR_DAYS) {
      expect(Object.hasOwn(ART_USES, adventArtUse(day)), `art.json uses has advent:${day}`).toBe(true);
      expect(adventArtwork(day), `December ${day}: ${ADVENT_ART[day]}`).toBeDefined();
    }
    expect(Object.keys(adventDoorArt())).toHaveLength(25);
  });

  it("reads the doors from art.json, which names no door outside December 1 to 25", () => {
    const doors = Object.keys(ART_USES).filter((use) => use.startsWith("advent:"));
    expect(doors.sort()).toEqual(ADVENT_DOOR_DAYS.map(adventArtUse).sort());
    for (const day of ADVENT_DOOR_DAYS) expect(ADVENT_ART[day]).toBe(ART_USES[adventArtUse(day)]);
  });

  it("hangs a Nativity painting behind door 25 (whichever the owner picks), with its credit in art.json", () => {
    const christmas = adventArtwork(25)!;
    expect(ARTWORKS).toContain(christmas);
    expect(christmas.title.length).toBeGreaterThan(0);
    expect(christmas.alt.length).toBeGreaterThan(20);
  });
});
