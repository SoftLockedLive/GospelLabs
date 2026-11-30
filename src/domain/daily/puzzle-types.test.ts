/**
 * Verse detective and Groups of three (4.5): the schema and its fairness checks, both checkers, the stored
 * result, the share text, personal bests, Discovery Card labels, pack answer clashes, and a rotation with
 * Wednesday and Friday given to the new types. The puzzles are the fixtures in fixtures/puzzle-types.json.
 */
import { describe, expect, it } from "vitest";
import { oneVerseReference, puzzleAnswerLabel, referenceSources } from "./card";
import { checkGroup, groupsFound, MAX_MISTAKES, mistakes, revealConnections, startConnections, tileOrder, tilesLeft, type ConnectionsState } from "./connections";
import { checkDailyContent } from "./content-checks";
import { answerKeys, checkPuzzlePacks } from "./packs";
import { connectionsDetail, dailyResultSchema, puzzleResult } from "./results";
import { scheduledType, scheduleGaps } from "./rotation";
import {
  DAILY_TYPE_LABELS,
  dailyPuzzleSchema,
  dailyScheduleSchema,
  packPuzzleSchema,
  type ConnectionsPuzzle,
  type DailyPuzzle,
  type VerseDetectivePuzzle,
} from "./schema";
import { shareText } from "./share";
import { personalBests } from "./streak";
import { markedVerse, revealDetective, ruledOutPhrases, startDetective, tapPhrase, tapsUsed } from "./verse-detective";
import fixtures from "./fixtures/puzzle-types.json";

const raw = fixtures.puzzles;
const parsed = raw.map((puzzle) => dailyPuzzleSchema.parse(puzzle)) as DailyPuzzle[];
const detective = parsed[0] as VerseDetectivePuzzle & { date: string };
const groups = parsed[2] as ConnectionsPuzzle & { date: string };

/** The issues a changed copy of a fixture gets. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a fixture is changed freely to test what the schema refuses
function issues(index: number, change: (puzzle: any) => void): string[] {
  const copy = structuredClone(raw[index]);
  change(copy);
  const result = dailyPuzzleSchema.safeParse(copy);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("the new types' schema", () => {
  it("accepts the four fixtures, two of each type, as daily puzzles and (undated, pack- sources) as pack puzzles", () => {
    expect(parsed.map((puzzle) => puzzle.type)).toEqual(["verse-detective", "verse-detective", "connections", "connections"]);
    for (const puzzle of raw) {
      const undated: Partial<typeof puzzle> = structuredClone(puzzle);
      delete undated.date;
      const renamed = JSON.parse(JSON.stringify(undated).replaceAll("daily-fixture", "pack-fixture"));
      expect(packPuzzleSchema.safeParse(renamed).success, puzzle.id).toBe(true);
    }
    expect(DAILY_TYPE_LABELS["verse-detective"]).toBe("Verse detective");
    expect(DAILY_TYPE_LABELS.connections).toBe("Groups of three");
  });

  it("Verse detective: every phrase is in its verse once, exactly as written, without overlaps", () => {
    expect(issues(0, (p) => (p.content.phrases[0].phrase = "abiding in the fields"))).toEqual([expect.stringContaining("isn't in verse 8 exactly as written")]);
    expect(issues(0, (p) => (p.content.phrases[0].verse = 12))).toEqual([expect.stringContaining("Verse 12 isn't in")]);
    expect(issues(0, (p) => (p.content.phrases[1].phrase = "the Lord"))).toEqual([expect.stringContaining("more than once")]);
    expect(issues(0, (p) => p.content.phrases.push({ id: "joy", verse: 10, phrase: "great joy" }))).toEqual([expect.stringContaining("overlaps another marked phrase")]);
    expect(issues(0, (p) => (p.content.phrases[1].id = "field"))).toContain("Phrase ids must be unique");
  });

  it("Verse detective: the answer is a marked phrase, the passage has 2–6 verses, and the paraphrase never quotes it", () => {
    expect(issues(0, (p) => (p.answer.phraseId = "nope"))).toEqual([expect.stringContaining("isn't a marked phrase")]);
    expect(issues(0, (p) => (p.content.phrases = p.content.phrases.slice(0, 2)))).not.toEqual([]);
    expect(
      issues(0, (p) => {
        p.sources[0].verses = p.sources[0].verses.slice(2, 3);
        p.content.phrases = [
          { id: "a", verse: 10, phrase: "Fear not" },
          { id: "b", verse: 10, phrase: "I bring you" },
          { id: "tidings", verse: 10, phrase: "good tidings of great joy, which shall be to all people" },
        ];
      }),
    ).toEqual([expect.stringContaining("2–6 verses")]);
    expect(issues(0, (p) => (p.content.paraphrase = "Good tidings of great joy, which shall be to all people!"))).toEqual([expect.stringContaining("paraphrase quotes the answer")]);
    // Three words in a row from the phrase is quoting it too; two is fine.
    expect(issues(0, (p) => (p.content.paraphrase = "News of great joy for everyone."))).toEqual([expect.stringContaining("three or more words in a row")]);
    expect(issues(0, (p) => (p.content.paraphrase = "News of great happiness for everyone."))).toEqual([]);
  });

  it("Groups of three: nine tiles, three groups of three, each tile in exactly one group", () => {
    expect(issues(2, (p) => p.content.tiles.pop())).not.toEqual([]);
    expect(issues(2, (p) => (p.answer.groups[1].tileIds = ["love", "joy", "gold"]))).toEqual(
      expect.arrayContaining([expect.stringContaining('"Peace" isn\'t in any group'), expect.stringContaining('"Gold" is in more than one group')]),
    );
    expect(issues(2, (p) => (p.answer.groups[0].tileIds[0] = "silver"))).toEqual(expect.arrayContaining([expect.stringContaining('"silver" isn\'t a tile')]));
    expect(issues(2, (p) => (p.content.tiles[1].text = "gold"))).toEqual([expect.stringContaining('Two tiles say "gold"')]);
    expect(issues(2, (p) => (p.answer.groups[1].id = "gifts"))).toContain("Group ids must be unique");
  });

  it("Groups of three: each group cites a scripture verse, and no tile is named in another group's verse", () => {
    expect(issues(2, (p) => (p.answer.groups[0].sourceId = "daily-nope"))).toEqual([expect.stringContaining('Unknown source "daily-nope"')]);
    expect(
      issues(2, (p) => {
        p.sources[0] = { id: p.sources[0].id, kind: "official", label: "A page", url: "https://www.churchofjesuschrist.org/study/manual/x?lang=eng", summary: "A page." };
      }),
    ).toEqual(expect.arrayContaining([expect.stringContaining("must cite a scripture source with verses")]));
    // "Faith" is in Galatians 5:22, so it could belong to the fruit of the Spirit too.
    const ambiguous = issues(2, (p) => {
      p.content.tiles[6].text = "Faith";
    });
    expect(ambiguous).toEqual([expect.stringContaining('"Faith" could belong to "The fruit of the Spirit" too')]);
    // Whole words only: "Sam" isn't in "the same country".
    expect(issues(3, (p) => p.sources[2].verses[0].text.length)).toEqual([]);
    expect(issues(2, (p) => (p.title = "The armor of God and more"))).toEqual([expect.stringContaining("The title gives a group away")]);
    // Any meaningful word of a label in the title gives it away, singular or plural; small words don't.
    expect(issues(2, (p) => (p.title = "Gifts and more"))).toEqual([expect.stringContaining('says "gifts" from "Gifts the wise men brought"')]);
    expect(issues(2, (p) => (p.title = "A gift from the New Testament"))).toEqual([expect.stringContaining('says "gifts"')]);
    // A tile named in another group's verse in its plural (or singular) form is ambiguous too.
    expect(
      issues(2, (p) => {
        p.sources[1].verses[0].text = "But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, shields,";
      }),
    ).toEqual([expect.stringContaining('"Shield" could belong to "The fruit of the Spirit" too')]);
  });
});

describe("Verse detective", () => {
  it("rules out a wrong tap with its feedback, ignores repeats, and is solved by the phrase the paraphrase says", () => {
    let state = startDetective();
    const wrong = tapPhrase(detective, state, "field");
    expect(wrong).toMatchObject({ correct: false, feedback: expect.stringContaining("where the shepherds were") });
    state = wrong.state;
    expect(tapPhrase(detective, state, "field").state).toBe(state);
    expect(ruledOutPhrases(detective, state)).toEqual(["field"]);
    const right = tapPhrase(detective, state, "tidings");
    expect(right.correct).toBe(true);
    expect(right.state.outcome).toBe("solved");
    expect(tapsUsed(right.state)).toBe(2);
    expect(tapPhrase(detective, right.state, "afraid").state).toBe(right.state);
    expect(revealDetective(startDetective())).toEqual({ tapped: [], outcome: "revealed" });
  });

  it("splits a verse around its marked phrases, keeping the text exactly as written", () => {
    const verse = detective.sources[0].verses![2].text;
    const pieces = markedVerse(verse, detective.content.phrases.filter((phrase) => phrase.verse === 10));
    expect(pieces.map((piece) => piece.text).join("")).toBe(verse);
    expect(pieces.filter((piece) => piece.phraseId).map((piece) => piece.phraseId)).toEqual(["tidings"]);
  });
});

describe("Groups of three", () => {
  const set = (puzzle: ConnectionsPuzzle, id: string) => puzzle.answer.groups.find((group) => group.id === id)!.tileIds;

  it("shows the tiles in an order that's the same for everyone and isn't the written one", () => {
    expect(tileOrder(groups).map((tile) => tile.id)).toEqual(tileOrder(groups).map((tile) => tile.id));
    expect(tileOrder(groups).map((tile) => tile.id)).not.toEqual(groups.content.tiles.map((tile) => tile.id));
    expect(new Set(tileOrder(groups).map((tile) => tile.id)).size).toBe(9);
  });

  it("finds a group, says when two of three go together, never counts the same miss twice, and finds the last group by elimination", () => {
    let state: ConnectionsState = startConnections();
    expect(checkGroup(groups, state, ["gold", "myrrh"])).toEqual({ ok: false, reason: "size" });
    const miss = checkGroup(groups, state, ["gold", "myrrh", "love"]);
    expect(miss).toMatchObject({ ok: true, near: true });
    state = miss.ok ? miss.state : state;
    expect(mistakes(state)).toBe(1);
    expect(checkGroup(groups, state, ["love", "myrrh", "gold"])).toEqual({ ok: false, reason: "repeated" });
    const far = checkGroup(groups, state, ["gold", "love", "shield"]);
    expect(far).toMatchObject({ ok: true, near: false });

    const first = checkGroup(groups, state, set(groups, "fruit"));
    expect(first).toMatchObject({ ok: true, group: "fruit" });
    state = first.ok ? first.state : state;
    expect(tilesLeft(groups, state).map((tile) => tile.id).sort()).toEqual([...set(groups, "gifts"), ...set(groups, "armor")].sort());
    expect(checkGroup(groups, state, ["love", "joy", "peace"])).toEqual({ ok: false, reason: "size" });

    const second = checkGroup(groups, state, set(groups, "armor"));
    expect(second).toMatchObject({ ok: true, group: "armor", last: "gifts" });
    state = second.ok ? second.state : state;
    expect(state).toMatchObject({ found: ["fruit", "armor", "gifts"], tries: "mgg", outcome: "solved" });
    expect(groupsFound(state)).toBe(3);
    expect(checkGroup(groups, state, set(groups, "gifts"))).toEqual({ ok: false, reason: "over" });
  });

  it("ends with the answer shown on the third mistake, the groups found first", () => {
    let state: ConnectionsState = startConnections();
    const found = checkGroup(groups, state, set(groups, "gifts"));
    state = found.ok ? found.state : state;
    for (const tiles of [
      ["love", "joy", "shield"],
      ["love", "helmet", "shield"],
      ["peace", "joy", "sword"],
    ]) {
      const result = checkGroup(groups, state, tiles);
      state = result.ok ? result.state : state;
    }
    expect(mistakes(state)).toBe(MAX_MISTAKES);
    expect(state).toMatchObject({ found: ["gifts", "fruit", "armor"], tries: "gmmm", outcome: "revealed" });
    expect(groupsFound(state)).toBe(1);
    expect(connectionsDetail(state, "revealed")).toEqual({ outcome: "revealed", tries: "gmmm", mistakes: 3, found: ["gifts"] });
    expect(revealConnections(groups, startConnections())).toMatchObject({ found: ["gifts", "fruit", "armor"], outcome: "revealed" });
  });
});

describe("results, share, bests, cards", () => {
  const input = (puzzle: DailyPuzzle) => ({ puzzle, date: puzzle.date, startedAt: new Date(`${puzzle.date}T12:00:00Z`), completedAt: new Date(`${puzzle.date}T12:03:00Z`) });

  it("stores taps or checks with the result, and the stored result is valid", () => {
    const tapped = puzzleResult(input(detective), { outcome: "solved", tapsUsed: 2, phraseCount: 4 });
    expect(tapped).toMatchObject({ id: "2026-12-30", type: "verse-detective", tapsUsed: 2, phraseCount: 4 });
    const checked = puzzleResult(input(groups), { outcome: "solved", tries: "mgg", mistakes: 1, cluesUsed: undefined });
    expect(checked).not.toHaveProperty("cluesUsed");
    for (const record of [tapped, checked]) expect(dailyResultSchema.safeParse(record).success).toBe(true);
    expect(dailyResultSchema.safeParse({ ...checked, tries: "mgx" }).success).toBe(false);
  });

  it("shares dots for taps and a square or cross per check: never the phrase, a tile, or a group", () => {
    const tapText = shareText({ type: "verse-detective", date: "2026-12-30", number: 32, outcome: "solved", tapsUsed: 2, phraseCount: 4, url: "https://example.org/daily" });
    expect(tapText).toBe("Gospel Labs daily puzzle #32 · Dec 30\nVerse detective\n●●○○\n\nhttps://example.org/daily");
    const groupText = shareText({ type: "connections", date: "2027-01-01", number: 34, outcome: "solved", tries: "mgg", url: "https://example.org/daily" });
    expect(groupText).toBe("Gospel Labs daily puzzle #34 · Jan 1\nGroups of three\n✕■■\n\nhttps://example.org/daily");
    expect(shareText({ type: "connections", date: "2027-01-01", number: 34, outcome: "revealed", tries: "", url: "u" })).toContain("(answer shown)");
    expect(shareText({ type: "verse-detective", date: "2026-12-30", number: 32, outcome: "revealed", tapsUsed: 0, phraseCount: 4, url: "u" })).toContain("○○○○ (answer shown)");
    for (const text of [tapText, groupText]) expect(text).not.toMatch(/tidings|gold|armor|wise|streak|connections/i);
  });

  it("keeps the fewest taps and the fewest mistakes, from solved puzzles only", () => {
    const base = { dataVersion: 1, puzzleId: "x", startedAt: "2026-12-30T12:00:00.000Z", completedAt: "2026-12-30T12:01:00.000Z", updatedAt: "2026-12-30T12:01:00.000Z" };
    const bests = personalBests([
      { ...base, id: "2026-12-30", date: "2026-12-30", type: "verse-detective", outcome: "solved", tapsUsed: 3, phraseCount: 4 },
      { ...base, id: "2027-01-06", date: "2027-01-06", type: "verse-detective", outcome: "solved", tapsUsed: 1, phraseCount: 3 },
      { ...base, id: "2027-01-01", date: "2027-01-01", type: "connections", outcome: "solved", tries: "mgg", mistakes: 1 },
      { ...base, id: "2027-01-08", date: "2027-01-08", type: "connections", outcome: "revealed", tries: "mmm", mistakes: 0 },
    ]);
    expect(bests).toEqual({ detective: { tapsUsed: 1, phraseCount: 3, date: "2027-01-06" }, groups: { mistakes: 1, date: "2027-01-01" } });
  });

  it("labels a card by the phrase's verse or the three groups, and keeps every group's verse", () => {
    expect(puzzleAnswerLabel(detective)).toBe("Luke 2:10");
    expect(puzzleAnswerLabel(parsed[1] as VerseDetectivePuzzle)).toBe("Mosiah 2:17");
    expect(puzzleAnswerLabel(groups)).toBe("Gifts the wise men brought · The fruit of the Spirit · The armor of God");
    expect(referenceSources(groups).map((source) => source.label)).toEqual(["Matthew 2:11", "Galatians 5:22", "Ephesians 6:16–17"]);
    expect(oneVerseReference("Mosiah 2:17, 21", 21)).toBe("Mosiah 2:21");
    expect(oneVerseReference("John 3:14–18", 16)).toBe("John 3:16");
    expect(oneVerseReference("Guide to the Scriptures: Faith", 1)).toBeNull();
  });
});

describe("packs and the rotation", () => {
  const context = { passages: new Set<string>(), sessions: new Set<string>(), concepts: new Set<string>(), sources: new Map() };
  const asPack = (puzzle: (typeof raw)[number], id: string) => {
    const undated: Partial<typeof puzzle> = structuredClone(puzzle);
    delete undated.date;
    return { ...JSON.parse(JSON.stringify(undated).replaceAll("daily-fixture", "pack-fixture")), id };
  };

  it("refuses a pack puzzle with a daily puzzle's phrase or one of its groups", () => {
    expect(answerKeys(detective)).toEqual(["goodtidingsofgreatjoywhichshallbetoallpeople"]);
    expect(answerKeys(groups)).toContain("group:frankincense+gold+myrrh");
    const pack = { id: "test", status: "ready", reviewStatus: "ai-draft", title: "Test", description: "Test.", puzzles: [asPack(raw[0], "p-1"), asPack(raw[2], "p-2"), asPack(raw[3], "p-3")] };
    const { issues: clashes } = checkPuzzlePacks({ test: pack }, [detective, groups], context);
    expect(clashes.filter((line) => line.includes("also the daily puzzle"))).toHaveLength(1 + 3);
    expect(checkPuzzlePacks({ test: pack }, [], context).issues).toEqual([]);
  });

  it("can give Wednesday to Verse detective and Friday to Groups of three", () => {
    const schedule = dailyScheduleSchema.parse({
      startDate: "2026-11-29",
      weekdays: {
        sunday: "who-am-i",
        monday: "verse-wordle",
        tuesday: "who-am-i",
        wednesday: "verse-detective",
        thursday: "verse-wordle",
        friday: "connections",
        saturday: "verse-wordle",
      },
      overrides: { "2027-01-08": "who-am-i" },
    });
    expect(scheduledType(schedule, "2026-12-30")).toBe("verse-detective");
    expect(scheduledType(schedule, "2027-01-01")).toBe("connections");
    expect(scheduledType(schedule, "2027-01-08")).toBe("who-am-i");
    const { content, issues: found } = checkDailyContent({ puzzles: raw.slice(0, 3) }, schedule, context);
    expect(found).toEqual([]);
    expect(scheduleGaps(schedule, content!.puzzles, "2026-12-30", 3).map((gap) => gap.date)).toEqual(["2026-12-31"]);
    expect(checkDailyContent({ puzzles: raw }, schedule, context).issues).toEqual(["puzzles.json fixture-book-of-mormon-threes: 2027-01-08 is scheduled for who-am-i, not connections"]);
  });
});
