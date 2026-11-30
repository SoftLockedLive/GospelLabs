import { describe, expect, it } from "vitest";
import { ADVENT_ART, adventArtwork, adventDoorArt } from "./advent-art";

describe("the Advent paintings", () => {
  it("gives every door a painting that's in art.json", () => {
    for (let day = 1; day <= 25; day++) expect(adventArtwork(day), `December ${day}: ${ADVENT_ART[day]}`).toBeDefined();
    expect(Object.keys(adventDoorArt())).toHaveLength(25);
  });

  it("hangs the Holy Night behind door 25", () => {
    expect(ADVENT_ART[25]).toBe("correggio-holy-night");
  });
});
