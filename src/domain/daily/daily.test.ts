import { describe, expect, it } from "vitest";
import { dailyDiscoveryCard, findDailyCard, puzzleAnswerLabel } from "./card";
import { addDays, daysBetween, formatLongDateKey, isDateKey, localDateKey, weekdayOf } from "./date";
import { keepGoing, type StepSummary } from "./keep-going";
import { dailyResultSchema, firstCompletion, puzzleResult, whoAmIDetail, wordleDetail } from "./results";
import { pastPuzzles, puzzleForDate, puzzleNumber, scheduledType, scheduleGaps } from "./rotation";
import { dailyPuzzleSchema, type VerseWordlePuzzle, type WhoAmIPuzzle } from "./schema";
import { clueDots, shareText } from "./share";
import { currentStreak, GRACE_RULE, milestoneToday, personalBests, puzzleDays } from "./streak";
import { blankedVerse, decodeMarks, encodeMarks, keyboardMarks, markGuess, openVerses, revealWordle, startWordle, submitGuess } from "./verse-wordle";
import { guessWhoAmI, openNextClue, revealWhoAmI, startWhoAmI } from "./who-am-i";
import { containsLonger, countWord, mentions } from "./words";

const verse = (number: number, text: string) => ({ number, text });

const whoAmI: WhoAmIPuzzle = dailyPuzzleSchema.parse({
  type: "who-am-i",
  id: "test-person",
  date: "2026-12-01",
  difficulty: "easy",
  title: "A New Testament person",
  content: {
    category: "person",
    prompt: "Who is it?",
    clues: [
      { id: "clue-1", sourceId: "daily-a" },
      { id: "clue-2", sourceId: "daily-b", lead: "Then:" },
      { id: "clue-3", sourceId: "daily-c" },
    ],
    options: [
      { id: "right", text: "The right one" },
      { id: "wrong", text: "Not them", feedback: "Read the next clue." },
      { id: "other", text: "Someone else" },
    ],
  },
  answer: { optionId: "right", names: ["Zacchaeus"] },
  context: "Context.",
  explanation: "Explanation.",
  references: ["daily-c"],
  sources: ["a", "b", "c"].map((id, i) => ({
    id: `daily-${id}`,
    kind: "scripture",
    label: `Luke 19:${i + 3}`,
    url: `https://www.churchofjesuschrist.org/study/scriptures/nt/luke/19?lang=eng&id=p${i + 3}`,
    verses: [verse(i + 3, `Verse ${i + 3} text.`)],
  })),
  reviewStatus: "ai-draft",
  review: { notes: [] },
}) as WhoAmIPuzzle;

const wordle: VerseWordlePuzzle = dailyPuzzleSchema.parse({
  type: "verse-wordle",
  id: "test-verse",
  date: "2026-12-03",
  difficulty: "easy",
  title: "From Proverbs",
  content: { sourceId: "daily-prov-3-4-6", verse: 5, reveal: [6, 4] },
  answer: { word: "trust" },
  context: "Context.",
  explanation: "Explanation.",
  references: ["daily-prov-3-4-6"],
  sources: [
    {
      id: "daily-prov-3-4-6",
      kind: "scripture",
      label: "Proverbs 3:4–6",
      url: "https://www.churchofjesuschrist.org/study/scriptures/ot/prov/3?lang=eng&id=p4-p6#p4",
      verses: [
        verse(4, "So shalt thou find favour and good understanding in the sight of God and man."),
        verse(5, "¶ Trust in the Lord with all thine heart; and lean not unto thine own understanding."),
        verse(6, "In all thy ways acknowledge him, and he shall direct thy paths."),
      ],
    },
  ],
  reviewStatus: "ai-draft",
  review: { notes: [] },
}) as VerseWordlePuzzle;

describe("dates", () => {
  it("reads the calendar date in the player's own zone, not UTC", () => {
    // 10 pm in Boise on Nov 30 is already Dec 1 in UTC.
    const evening = new Date("2026-12-01T05:00:00Z");
    expect(localDateKey(evening, "America/Boise")).toBe("2026-11-30");
    expect(localDateKey(evening, "UTC")).toBe("2026-12-01");
    expect(localDateKey(evening, "Pacific/Auckland")).toBe("2026-12-01");
  });

  it("gives one date per local day across a daylight-saving change, never skipping or repeating", () => {
    // US clocks spring forward on 2026-03-08 and fall back on 2026-11-01.
    for (const [start, zone] of [
      ["2026-03-06T12:00:00Z", "America/Denver"],
      ["2026-10-30T12:00:00Z", "America/Denver"],
      ["2026-03-27T12:00:00Z", "Europe/London"],
    ] as const) {
      const seen: string[] = [];
      // Every hour for four days: each local date appears in one unbroken run.
      for (let hour = 0; hour < 96; hour++) {
        const key = localDateKey(new Date(Date.parse(start) + hour * 3_600_000), zone);
        if (seen[seen.length - 1] !== key) seen.push(key);
      }
      for (let i = 1; i < seen.length; i++) expect(daysBetween(seen[i - 1], seen[i])).toBe(1);
      expect(new Set(seen).size).toBe(seen.length);
    }
  });

  it("does calendar arithmetic on the date itself", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-08", -1)).toBe("2026-03-07");
    expect(daysBetween("2026-11-30", "2026-12-27")).toBe(27);
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    expect(weekdayOf("2026-11-30")).toBe("monday");
    expect(formatLongDateKey("2026-11-30")).toBe("Monday, November 30");
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("2026-2-3")).toBe(false);
  });
});

describe("rotation", () => {
  const schedule = {
    startDate: "2026-11-30",
    weekdays: { sunday: "who-am-i", monday: "verse-wordle", tuesday: "who-am-i", wednesday: "who-am-i", thursday: "verse-wordle", friday: "who-am-i", saturday: "verse-wordle" },
    overrides: { "2026-12-03": "who-am-i" },
  } as const;

  it("follows the weekday, unless a date is overridden", () => {
    expect(scheduledType(schedule, "2026-11-30")).toBe("verse-wordle");
    expect(scheduledType(schedule, "2026-12-01")).toBe("who-am-i");
    expect(scheduledType(schedule, "2026-12-03")).toBe("who-am-i");
  });

  it("numbers puzzles from the start date", () => {
    expect(puzzleNumber(schedule, "2026-11-30")).toBe(1);
    expect(puzzleNumber(schedule, "2026-12-27")).toBe(28);
    expect(puzzleNumber(schedule, "2026-11-29")).toBeNull();
  });

  it("finds the puzzle for a date, lists only past ones for practice, and reports gaps", () => {
    const puzzles = [
      { date: "2026-11-30", type: "verse-wordle" as const },
      { date: "2026-12-01", type: "who-am-i" as const },
      { date: "2026-12-02", type: "verse-wordle" as const },
    ];
    expect(puzzleForDate(puzzles, "2026-12-01")).toBe(puzzles[1]);
    expect(pastPuzzles(puzzles, "2026-12-01").map((p) => p.date)).toEqual(["2026-11-30"]);
    expect(scheduleGaps(schedule, puzzles, "2026-11-30", 4)).toEqual([
      { date: "2026-12-02", expected: "who-am-i", found: "verse-wordle" },
      { date: "2026-12-03", expected: "who-am-i", found: undefined },
    ]);
  });
});

describe("the puzzle schema", () => {
  it("refuses a clue that gives the answer away", () => {
    const leaky = structuredClone(whoAmI);
    leaky.sources[0].verses = [verse(3, "And, behold, there was a man named Zacchæus.")];
    const result = dailyPuzzleSchema.safeParse(leaky);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain("gives the answer away");
  });

  it("refuses a missing word that isn't in its verse, or that a revealed verse would give away", () => {
    expect(dailyPuzzleSchema.safeParse({ ...wordle, answer: { word: "faith" } }).success).toBe(false);
    const leaky = structuredClone(wordle);
    leaky.sources[0].verses![2] = verse(6, "Trust him, and he shall direct thy paths.");
    expect(dailyPuzzleSchema.safeParse(leaky).error?.issues[0].message).toContain('contains "trust"');
  });

  it("refuses unknown sources and source ids without the daily- prefix", () => {
    expect(dailyPuzzleSchema.safeParse({ ...wordle, references: ["nope"] }).success).toBe(false);
    const renamed = structuredClone(wordle);
    renamed.sources[0].id = "prov-3-4-6";
    expect(dailyPuzzleSchema.safeParse(renamed).success).toBe(false);
  });

  it("refuses an unknown review status", () => {
    expect(dailyPuzzleSchema.safeParse({ ...wordle, reviewStatus: "reviewed" }).success).toBe(false);
    expect(dailyPuzzleSchema.safeParse({ ...wordle, reviewStatus: "ceo-reviewed" }).success).toBe(true);
  });
});

describe("words", () => {
  it("compares words without case, punctuation, or the æ ligature", () => {
    expect(mentions("there was a man named Zacchæus,", "Zacchaeus")).toBe(true);
    expect(mentions("they are engraven upon plates of brass.", "plates of brass")).toBe(true);
    expect(mentions("the brass of the plates", "plates of brass")).toBe(false);
    expect(countWord("learn wisdom; that ye may learn that", "learn")).toBe(2);
    expect(containsLonger("these swelling motions", "swell")).toBe(true);
  });
});

describe("Who am I?", () => {
  it("starts with one clue; a wrong guess rules the option out and opens the next clue", () => {
    let state = startWhoAmI(whoAmI);
    expect(state.examined).toEqual(["clue-1"]);
    const wrong = guessWhoAmI(whoAmI, state, "wrong");
    expect(wrong).toMatchObject({ correct: false, feedback: "Read the next clue." });
    state = wrong.state;
    expect(state.examined).toEqual(["clue-1", "clue-2"]);
    const right = guessWhoAmI(whoAmI, state, "right");
    expect(right.correct).toBe(true);
    expect(right.state.outcome).toBe("solved");
  });

  it("opens clues one at a time, up to the last, and can show the answer", () => {
    let state = startWhoAmI(whoAmI);
    state = openNextClue(whoAmI, openNextClue(whoAmI, openNextClue(whoAmI, state)));
    expect(state.examined).toEqual(["clue-1", "clue-2", "clue-3"]);
    expect(revealWhoAmI(whoAmI, startWhoAmI(whoAmI))).toMatchObject({ outcome: "revealed", examined: ["clue-1", "clue-2", "clue-3"] });
  });

  it("records the clues it took", () => {
    const state = guessWhoAmI(whoAmI, guessWhoAmI(whoAmI, startWhoAmI(whoAmI), "wrong").state, "right").state;
    const input = { puzzle: whoAmI, date: "2026-12-01", startedAt: new Date("2026-12-01T15:00:00Z"), completedAt: new Date("2026-12-01T15:02:00Z") };
    const result = puzzleResult(input, whoAmIDetail(whoAmI, state, "solved"));
    expect(result).toMatchObject({ id: "2026-12-01", cluesUsed: 2, clueCount: 3, outcome: "solved", updatedAt: "2026-12-01T15:02:00.000Z" });
    expect(dailyResultSchema.safeParse(result).success).toBe(true);
  });
});

describe("Missing word", () => {
  it("marks letters like the board game, counting repeated letters only as often as the answer has them", () => {
    expect(markGuess("trust", "trust")).toEqual(Array(5).fill("correct"));
    expect(markGuess("sweet", "trust")).toEqual(["present", "absent", "absent", "absent", "correct"]);
    expect(markGuess("tttxx", "trust")).toEqual(["correct", "present", "absent", "absent", "absent"]);
    expect(decodeMarks(encodeMarks(markGuess("stair", "trust")))).toEqual(markGuess("stair", "trust"));
  });

  it("needs five letters, refuses a repeat, and opens one more verse per wrong guess", () => {
    let state = startWordle();
    expect(submitGuess(wordle, state, "tru")).toEqual({ ok: false, reason: "too-short" });
    expect(openVerses(wordle, state)).toEqual([5]);
    const first = submitGuess(wordle, state, "Faith");
    if (!first.ok) throw new Error("refused");
    state = first.state;
    expect(openVerses(wordle, state)).toEqual([5, 6]);
    expect(submitGuess(wordle, state, "faith")).toEqual({ ok: false, reason: "repeated" });
    const second = submitGuess(wordle, state, "heart");
    if (!second.ok) throw new Error("refused");
    expect(openVerses(wordle, second.state)).toEqual([4, 5, 6]);
    const third = submitGuess(wordle, second.state, "trust");
    expect(third).toMatchObject({ ok: true, correct: true, state: { outcome: "solved" } });
  });

  it("ends after six guesses with the answer shown, and keeps the guesses for history", () => {
    let state = startWordle();
    for (const guess of ["apple", "bread", "cloud", "dance", "eagle", "flame"]) {
      const result = submitGuess(wordle, state, guess);
      if (!result.ok) throw new Error("refused");
      state = result.state;
    }
    expect(state.outcome).toBe("revealed");
    expect(submitGuess(wordle, state, "trust")).toEqual({ ok: false, reason: "over" });
    expect(revealWordle(startWordle()).outcome).toBe("revealed");
    const result = puzzleResult({ puzzle: wordle, date: "2026-12-03", startedAt: new Date(), completedAt: new Date() }, wordleDetail(wordle.answer.word, state, "revealed"));
    expect(result.marks).toHaveLength(6);
    expect(dailyResultSchema.safeParse(result).success).toBe(true);
  });

  it("hides every copy of the word but keeps the verse's punctuation", () => {
    const pieces = blankedVerse("¶ Trust in the Lord; trust him.", "trust");
    expect(pieces).toEqual([{ text: "¶ " }, { text: "Trust", blank: true }, { text: " in the Lord; " }, { text: "trust", blank: true }, { text: " him." }]);
    expect(pieces.map((piece) => piece.text).join("")).toBe("¶ Trust in the Lord; trust him.");
  });

  it("shows each letter's best mark on the keyboard", () => {
    const marks = keyboardMarks(["sweet", "trust"], "trust");
    expect(marks.get("t")).toBe("correct");
    expect(marks.get("w")).toBe("absent");
  });
});

describe("streak", () => {
  const run = (from: string, days: number) => Array.from({ length: days }, (_, i) => addDays(from, i));
  /** A calendar with a puzzle every day (the tests before 4.6, when every day had one). */
  const EVERY_DAY = () => true;

  it("counts days played up to today, and isn't ended by today not being played yet", () => {
    expect(currentStreak(run("2026-12-01", 3), "2026-12-03", EVERY_DAY)).toEqual({ days: 3, graceDays: 0, playedToday: true });
    expect(currentStreak(run("2026-12-01", 3), "2026-12-04", EVERY_DAY)).toEqual({ days: 3, graceDays: 0, playedToday: false });
    expect(currentStreak([], "2026-12-04", EVERY_DAY).days).toBe(0);
  });

  it(`covers one missed day per ${GRACE_RULE.perDays} days`, () => {
    // Played Dec 1–3, missed Dec 4, played Dec 5–6.
    const played = [...run("2026-12-01", 3), ...run("2026-12-05", 2)];
    expect(currentStreak(played, "2026-12-06", EVERY_DAY)).toEqual({ days: 5, graceDays: 1, playedToday: true });
    // Missed yesterday, today not played yet: still going.
    expect(currentStreak(run("2026-12-01", 3), "2026-12-05", EVERY_DAY)).toMatchObject({ days: 3, graceDays: 1 });
  });

  it("starts again after two missed days within the window", () => {
    // Missed Dec 4 and Dec 7.
    const played = [...run("2026-12-01", 3), ...run("2026-12-05", 2), ...run("2026-12-08", 2)];
    expect(currentStreak(played, "2026-12-09", EVERY_DAY)).toEqual({ days: 2, graceDays: 0, playedToday: true });
    // Two days in a row missed.
    expect(currentStreak(run("2026-12-01", 3), "2026-12-06", EVERY_DAY).days).toBe(0);
  });

  it("covers missing the same weekday every week (one grace day per 7 days)", () => {
    // Never on Sundays: Dec 6, 13, 20, 27 missed, every other day from Nov 30 to Dec 28 played.
    const played = run("2026-11-30", 29).filter((date) => weekdayOf(date) !== "sunday");
    expect(currentStreak(played, "2026-12-28", EVERY_DAY)).toEqual({ days: 25, graceDays: 4, playedToday: true });
    // Two misses six days apart still start it again.
    const closer = run("2026-11-30", 14).filter((date) => date !== "2026-12-02" && date !== "2026-12-08");
    expect(currentStreak(closer, "2026-12-13", EVERY_DAY).days).toBe(5);
  });

  it("covers missed days more than a week apart", () => {
    // Missed Dec 4 and Dec 12.
    const played = [...run("2026-12-01", 3), ...run("2026-12-05", 7), ...run("2026-12-13", 2)];
    expect(currentStreak(played, "2026-12-14", EVERY_DAY)).toEqual({ days: 12, graceDays: 2, playedToday: true });
  });

  it("is the same whatever order the history is in (merged from two devices)", () => {
    const played = [...run("2026-12-01", 3), ...run("2026-12-05", 2)];
    expect(currentStreak([...played].reverse(), "2026-12-06", EVERY_DAY)).toEqual(currentStreak(played, "2026-12-06", EVERY_DAY));
  });

  it("notes milestones only on the day they're reached", () => {
    const results = run("2026-12-01", 7).map((date) => ({ date }));
    expect(milestoneToday(results, "2026-12-07", EVERY_DAY)).toEqual({ kind: "days", days: 7 });
    expect(milestoneToday(results, "2026-12-08", EVERY_DAY)).toBeNull();
    expect(milestoneToday(results.slice(0, 6), "2026-12-06", EVERY_DAY)).toBeNull();
    const hundred = run("2026-01-01", 100).map((date, i) => ({ date: i === 50 ? addDays(date, -400) : date }));
    expect(milestoneToday(hundred, hundred[99].date, EVERY_DAY)).toEqual({ kind: "puzzles", count: 100 });
  });

  describe("days with no puzzle", () => {
    // The real calendar's shape: puzzles every day through Jan 31, nothing after.
    const calendar = puzzleDays(run("2026-11-29", 64).map((date) => ({ date })));

    it("never break the streak after the calendar ends (the Feb 1 edge)", () => {
      const played = run("2027-01-20", 12); // Jan 20–31, every day.
      expect(calendar("2027-01-31")).toBe(true);
      expect(calendar("2027-02-01")).toBe(false);
      // Feb 1: nothing to play, nothing missed, and the streak is still there.
      expect(currentStreak(played, "2027-02-01", calendar)).toEqual({ days: 12, graceDays: 0, playedToday: false });
      // Weeks later it still stands: no scheduled day has gone by unplayed.
      expect(currentStreak(played, "2027-03-15", calendar)).toEqual({ days: 12, graceDays: 0, playedToday: false });
      // With every day counted as a puzzle day, Feb 1–2 would have ended it: the old cliff.
      expect(currentStreak(played, "2027-02-03", EVERY_DAY).days).toBe(0);
    });

    it("skip a gap inside the calendar without using a grace day", () => {
      // No puzzle on Dec 4; played Dec 1–3 and 5–6.
      const gappy = (date: string) => date !== "2026-12-04";
      const played = [...run("2026-12-01", 3), ...run("2026-12-05", 2)];
      expect(currentStreak(played, "2026-12-06", gappy)).toEqual({ days: 5, graceDays: 0, playedToday: true });
      // So a real miss two days later is still covered by grace (it would not be if the gap counted).
      const later = [...played, ...run("2026-12-08", 2)]; // missed Dec 7
      expect(currentStreak(later, "2026-12-09", gappy)).toEqual({ days: 7, graceDays: 1, playedToday: true });
      expect(currentStreak(later, "2026-12-09", EVERY_DAY)).toEqual({ days: 2, graceDays: 0, playedToday: true });
    });

    it("still use grace for a real miss before the calendar ends, and end on two close misses", () => {
      // Missed Jan 29 (covered by grace), played Jan 30–31, then the calendar ends.
      const played = [...run("2027-01-20", 9), ...run("2027-01-30", 2)];
      expect(currentStreak(played, "2027-02-10", calendar)).toEqual({ days: 11, graceDays: 1, playedToday: false });
      // Missed Jan 27 and Jan 31 (four days apart): the streak is what came after the newer miss, so none.
      const twoMisses = [...run("2027-01-20", 7), ...run("2027-01-28", 3)];
      expect(currentStreak(twoMisses, "2027-02-05", calendar).days).toBe(0);
    });

    it("count the last day's play, and the result screen's milestone on it", () => {
      const played = run("2027-01-25", 7).map((date) => ({ date }));
      expect(milestoneToday(played, "2027-01-31", calendar)).toEqual({ kind: "days", days: 7 });
      expect(milestoneToday(played, "2027-02-01", calendar)).toBeNull();
    });
  });

  it("finds personal bests among solved puzzles", () => {
    const base = { dataVersion: 1, puzzleId: "p", startedAt: "2026-12-01T00:00:00.000Z", completedAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };
    const bests = personalBests([
      { ...base, id: "2026-12-01", date: "2026-12-01", type: "who-am-i", outcome: "solved", cluesUsed: 3, clueCount: 4 },
      { ...base, id: "2026-12-02", date: "2026-12-02", type: "who-am-i", outcome: "solved", cluesUsed: 2, clueCount: 3 },
      { ...base, id: "2026-12-04", date: "2026-12-04", type: "who-am-i", outcome: "revealed", cluesUsed: 1, clueCount: 3 },
      { ...base, id: "2026-12-03", date: "2026-12-03", type: "verse-wordle", outcome: "solved", guesses: ["aaaaa", "trust"] },
    ]);
    expect(bests).toEqual({ whoAmI: { cluesUsed: 2, clueCount: 3, date: "2026-12-02" }, wordle: { guesses: 2, date: "2026-12-03" } });
  });
});

describe("results", () => {
  it("keep the first completion of a date", () => {
    const a = { completedAt: "2026-12-01T10:00:00.000Z" };
    const b = { completedAt: "2026-12-01T09:00:00.000Z" };
    expect(firstCompletion(a, b)).toBe(b);
    expect(firstCompletion(b, a)).toBe(b);
  });
});

describe("share", () => {
  it("is spoiler-free: number, date, dots or grid, and the link; never the streak or the answer", () => {
    const whoText = shareText({ type: "who-am-i", date: "2026-12-01", number: 2, outcome: "solved", cluesUsed: 2, clueCount: 3, url: "https://example.org/daily" });
    expect(whoText).toBe("Gospel Labs daily puzzle #2 · Dec 1\nWho am I?\n●●○\n\nhttps://example.org/daily");
    const wordText = shareText({ type: "verse-wordle", date: "2026-12-03", number: 4, outcome: "solved", marks: ["paaac", "ccccc"], url: "https://example.org/daily" });
    expect(wordText).toBe("Gospel Labs daily puzzle #4 · Dec 3\nMystery word\n◐○○○●\n●●●●●\n\nhttps://example.org/daily");
    for (const text of [whoText, wordText]) {
      expect(text).not.toMatch(/streak|trust/i);
    }
    expect(clueDots(1, 4)).toBe("●○○○");
  });
});

describe("keep going", () => {
  const steps: StepSummary[] = [
    { kind: "passage", id: "a", title: "A", reference: "Alma 1:1", concepts: ["faith"] },
    { kind: "passage", id: "b", title: "B", reference: "Alma 2:1", concepts: ["faith", "hope"] },
    { kind: "connect", id: "c", title: "C", reference: "John 1:1" },
  ];
  it("offers the named step, else the passage sharing the most concepts", () => {
    expect(keepGoing({ related: { kind: "connect", id: "c" }, concepts: [] }, steps)?.id).toBe("c");
    expect(keepGoing({ concepts: ["faith", "hope"] }, steps)?.id).toBe("b");
    expect(keepGoing({ related: { kind: "connect", id: "draft" }, concepts: ["faith"] }, steps)?.id).toBe("a");
    expect(keepGoing({ concepts: ["grace"] }, steps)).toBeUndefined();
  });
});

describe("Discovery Cards", () => {
  it("keep the verses, the explanation as the labeled summary, and the question, and nothing about how it went", () => {
    const card = dailyDiscoveryCard({ puzzle: wordle, id: "card-1", now: new Date("2026-12-03T12:00:00Z") });
    expect(card).toMatchObject({
      origin: { kind: "daily", contentId: "test-verse" },
      title: "Proverbs 3:5",
      summary: "Context. Explanation.",
      sources: [{ id: "daily-prov-3-4-6", label: "Proverbs 3:4–6", kind: "scripture" }],
      notes: "",
    });
    expect(JSON.stringify(card)).not.toMatch(/guess|clue|streak/i);
    expect(puzzleAnswerLabel(whoAmI)).toBe("The right one");
    expect(findDailyCard([card], "test-verse")).toBe(card);
    expect(findDailyCard([card], "other")).toBeUndefined();
  });
});
