import { describe, expect, it } from "vitest";
import { STORY_SIZE, storyCard, storyFileName, storyLink } from "./story-image";

const url = "https://gospellabs.softlockedlive.com/daily?date=2026-12-03";

describe("the story image", () => {
  it("is a 1080×1920 story picture", () => {
    expect(STORY_SIZE).toEqual({ width: 1080, height: 1920 });
  });

  it("names the puzzle by number and date, its type, the app, and the address without the date", () => {
    const card = storyCard({ type: "verse-wordle", date: "2026-12-03", number: 4, outcome: "solved", marks: ["paaac", "ccccc"], url }, "2 guesses");
    expect(card).toEqual({
      app: "Gospel Labs",
      kicker: "Daily puzzle #4 · Dec 3",
      title: "Mystery word",
      marks: {
        kind: "grid",
        rows: [
          ["present", "absent", "absent", "absent", "correct"],
          ["correct", "correct", "correct", "correct", "correct"],
        ],
      },
      words: "2 guesses",
      link: "gospellabs.softlockedlive.com/daily",
    });
  });

  it("shows clue and tap dots, and the checks of a Groups of three", () => {
    expect(storyCard({ type: "who-am-i", date: "2026-12-01", number: 2, outcome: "solved", cluesUsed: 2, clueCount: 3, url }, null).marks).toEqual({
      kind: "dots",
      used: 2,
      total: 3,
    });
    expect(storyCard({ type: "verse-detective", date: "2026-12-01", number: 2, outcome: "revealed", tapsUsed: 9, phraseCount: 4, url }, null).marks).toEqual({
      kind: "dots",
      used: 4,
      total: 4,
    });
    expect(storyCard({ type: "connections", date: "2026-12-01", number: null, outcome: "solved", tries: "gmgg", url }, null)).toMatchObject({
      kicker: "Daily puzzle · Dec 1",
      marks: { kind: "tries", tries: ["found", "miss", "found", "found"] },
    });
  });

  it("carries nothing but the card's fields: no answer, no letters, no streak", () => {
    const card = storyCard({ type: "verse-wordle", date: "2026-12-03", number: 4, outcome: "revealed", marks: ["aaaaa"], url }, "Answer shown");
    expect(Object.keys(card).sort()).toEqual(["app", "kicker", "link", "marks", "title", "words"]);
    expect(JSON.stringify(card)).not.toMatch(/streak|guesses":/i);
  });

  it("reads the address as host and path, and names the file by number or date", () => {
    expect(storyLink("http://localhost:3232/daily?date=2026-12-03")).toBe("localhost:3232/daily");
    expect(storyLink("https://example.org/")).toBe("example.org");
    expect(storyFileName({ number: 12, date: "2026-12-03" })).toBe("gospel-labs-12.png");
    expect(storyFileName({ number: null, date: "2026-12-03" })).toBe("gospel-labs-2026-12-03.png");
  });
});
