/**
 * Connect with Christ sessions, each shown as a moment of about five
 * unhurried minutes (its passage, one phrase, one question), with the rest
 * folded under "Go deeper". Also checks the registry's rules for phrases and
 * witnesses, review status, and the paintings paired with moments.
 */
import { describe, expect, it } from "vitest";
import rawConnect from "@/content/connect/sessions.json";
import { STUDY_CONTENT } from "@/lib/study-content";
import { ART_USES, artFor } from "@/lib/art";
import { buildContentRegistry, normalizeVerseText } from "./content-registry";
import { CHRISTMAS_SERIES } from "./connect-series";
import { CONNECT_FORMATS, noticesAt, noticesListed } from "./content-schema";
import { SAMPLE_CONTENT } from "./test-fixtures";
import { connectMoment } from "./connect-moment";
import { CONNECT_MINUTES_RANGE, estimateConnectMoment } from "./time-estimates";

const sessions = STUDY_CONTENT.connectSessions;
const sources = STUDY_CONTENT.sources;

/** The 15 sessions written with AI in 3.2. They show as moments, marked ai-draft until the owner reviews them. */
const NEW_SESSIONS = [
  "my-beloved-son",
  "be-thou-clean",
  "to-seek-and-to-save",
  "dost-thou-wash-my-feet",
  "why-weepest-thou",
  "go-and-do-thou-likewise",
  "consider-the-lilies",
  "as-little-children",
  "it-is-written",
  "god-so-loved-the-world",
  "good-tidings",
  "thy-will-be-done",
  "i-stand-at-the-door",
  "rock-of-our-redeemer",
  "that-he-lives",
];

/** The Christmas series' new moments, written with AI in 4.5 (good-tidings, from 3.2, is in the series too). */
const CHRISTMAS_SESSIONS = ["unto-us-a-child-is-born", "he-loveth-his-children", "a-sign-at-his-coming", "on-the-morrow-come-i", "let-us-now-go", "worshipped-him"];
const AI_DRAFTS = [...NEW_SESSIONS, ...CHRISTMAS_SESSIONS];

describe("Connect sessions", () => {
  const all = rawConnect.sessions;

  it("offers 36 sessions: 10 in each format, and the Christmas moments in theirs", () => {
    expect(all).toHaveLength(36);
    const yearRound = all.filter((session) => !CHRISTMAS_SESSIONS.includes(session.id));
    for (const format of CONNECT_FORMATS) expect(yearRound.filter((session) => session.format === format)).toHaveLength(10);
  });

  it("shows every session, with the 21 written with AI marked ai-draft until the owner reviews them", () => {
    expect(AI_DRAFTS).toHaveLength(21);
    for (const session of all) {
      expect(session.status, session.id).toBe("ready");
      expect(session.reviewStatus, session.id).toBe(AI_DRAFTS.includes(session.id) ? "ai-draft" : "ceo-reviewed");
    }
  });

  it("has every Christmas moment in the series, each with its painting", () => {
    expect([...CHRISTMAS_SERIES.sessionIds].sort()).toEqual([...CHRISTMAS_SESSIONS, "good-tidings"].sort());
    const ids = new Set(sessions.map((session) => session.id));
    for (const id of CHRISTMAS_SERIES.sessionIds) {
      expect(ids.has(id), id).toBe(true);
      expect(artFor(`connect:${id}`), id).toBeDefined();
    }
  });

  it("takes about five minutes each as a moment, at a real pace", () => {
    const minutes = sessions.map((session) => estimateConnectMoment(session, sources).minutes);
    sessions.forEach((session, index) => {
      expect(minutes[index], `${session.id}: ${minutes[index].toFixed(1)} min`).toBeGreaterThanOrEqual(CONNECT_MINUTES_RANGE[0]);
      expect(minutes[index], `${session.id}: ${minutes[index].toFixed(1)} min`).toBeLessThanOrEqual(CONNECT_MINUTES_RANGE[1]);
    });
    const average = minutes.reduce((sum, value) => sum + value, 0) / minutes.length;
    expect(average).toBeGreaterThanOrEqual(4.75);
    expect(average).toBeLessThanOrEqual(5.25);
  });

  it("shows only phrases, questions and a witness the session has, and keeps the moment's first phrase and question", () => {
    for (const session of sessions) {
      const moment = connectMoment(session);
      expect(moment.reflection, session.id).toEqual(session.phrases[0]);
      expect(moment.question, session.id).toEqual(session.ponder[0]);
      expect([...moment.reflections, ...moment.deeper.phrases], session.id).toEqual(session.phrases);
      expect([...moment.questions, ...moment.deeper.questions], session.id).toEqual(session.ponder);
      expect(moment.witness ?? moment.deeper.witness, session.id).toEqual(session.witness);
    }
  });

  it("gives every moment a phrase to stay with and a question to ponder", () => {
    for (const session of sessions) {
      expect(session.phrases[0], session.id).toBeDefined();
      expect(session.ponder[0], session.id).toBeDefined();
    }
  });

  it("gives every session two to four phrases from its own scripture, word for word", () => {
    for (const session of sessions) {
      expect(session.phrases.length, session.id).toBeGreaterThanOrEqual(2);
      expect(session.phrases.length, session.id).toBeLessThanOrEqual(4);
      const verses = sources.get(session.sourceId)?.verses ?? [];
      for (const phrase of session.phrases) {
        const verse = verses.find((v) => v.number === phrase.verse);
        expect(verse && normalizeVerseText(verse.text).includes(normalizeVerseText(phrase.phrase)), `${session.id}: “${phrase.phrase}”`).toBe(true);
      }
    }
  });

  it("gives every session another witness, a different passage each time", () => {
    const mains = new Set(sessions.map((session) => session.sourceId));
    const witnesses = sessions.map((session) => session.witness?.sourceId);
    expect(witnesses.every(Boolean)).toBe(true);
    expect(new Set(witnesses).size).toBe(witnesses.length);
    for (const id of witnesses) expect(mains.has(id!), `${id} is also a session's own scripture`).toBe(false);
  });

  it("draws from across the scriptures, not a few accounts", () => {
    const books = new Set(sessions.map((session) => sources.get(session.sourceId)?.label.replace(/ \d+:.*$/, "")));
    expect(books.size).toBeGreaterThanOrEqual(12);
    // Each chapter once, except that the Christmas series, which tells one story, may come back to Luke 2.
    const chapters = sessions.map((session) => sources.get(session.sourceId)?.label.replace(/:.*$/, ""));
    const outside = sessions.filter((session) => !CHRISTMAS_SERIES.sessionIds.includes(session.id)).map((session) => sources.get(session.sourceId)?.label.replace(/:.*$/, ""));
    const inSeries = sessions.filter((session) => CHRISTMAS_SERIES.sessionIds.includes(session.id)).map((session) => sources.get(session.sourceId)?.label.replace(/:.*$/, ""));
    expect(new Set(outside).size).toBe(outside.length);
    for (const chapter of inSeries) expect(outside, `${chapter} is also a year-round session's chapter`).not.toContain(chapter);
    expect(chapters.length - new Set(chapters).size).toBe(1);
  });
});

describe("details worth noticing", () => {
  const comparable = (text: string) =>
    text
      .toLowerCase()
      .replace(/[“”]/g, "")
      .replace(/[.,;:!?]+$/, "")
      .trim();
  const quotes = (text: string) => [...text.matchAll(/“([^”]+)”/g)].map((match) => comparable(match[1]));

  it("open from their phrase in the verse in every See Christ session, unless they quote a verse that isn't shown", () => {
    for (const session of sessions.filter((s) => s.format === "see")) {
      const verses = sources.get(session.sourceId)?.verses ?? [];
      const shown = (text: string) => verses.some((verse) => comparable(verse.text).includes(text));
      for (const detail of noticesListed(session.notice)) {
        expect(quotes(detail).some(shown), `${session.id}: “${detail}” quotes the passage, so it should open from that phrase`).toBe(false);
      }
      expect(noticesAt(session.notice).length, session.id).toBeGreaterThan(0);
    }
  });

  it("are tied to a phrase they speak of", () => {
    for (const session of sessions) {
      for (const detail of noticesAt(session.notice)) {
        const phrase = comparable(detail.phrase);
        const linked = comparable(detail.text).includes(phrase) || quotes(detail.text).some((quote) => phrase.includes(quote));
        expect(linked, `${session.id}: “${detail.phrase}” for “${detail.text}”`).toBe(true);
      }
    }
  });
});

describe("paintings paired with moments", () => {
  it("name a session and a painting that exist", () => {
    const ids = new Set(sessions.map((session) => session.id));
    const paired = Object.keys(ART_USES).filter((use) => use.startsWith("connect:"));
    expect(paired.length).toBeGreaterThan(0);
    for (const use of paired) {
      expect(ids.has(use.slice("connect:".length)), use).toBe(true);
      expect(artFor(use), use).toBeDefined();
    }
  });
});

describe("registry rules for phrases and witnesses", () => {
  const session = rawConnect.sessions.find((s) => s.id === "jesus-wept")!;
  /** The notice at `index` in a copy, for changing it. */
  const copyNotice = (index: number) => (copy: typeof session) => copy.notice![index] as unknown;
  const check = (change: (copy: typeof session) => void) => {
    const copy = structuredClone(session);
    change(copy);
    return buildContentRegistry({ ...SAMPLE_CONTENT, connect: { sessions: [copy] } }).issues.map((issue) => issue.message).join("\n");
  };

  it("accepts the session as written", () => {
    expect(check(() => {})).toBe("");
  });

  it("reports a phrase that isn't in its verse", () => {
    expect(check((copy) => (copy.phrases[0].phrase = "Jesus smiled."))).toMatch(/doesn't appear in verse/);
  });

  it("reports a missing witness or too few phrases on a ready session", () => {
    expect(check((copy) => delete (copy as { witness?: unknown }).witness)).toMatch(/needs another witness/);
    expect(check((copy) => (copy.phrases = copy.phrases.slice(0, 1)))).toMatch(/two to four phrases/);
  });

  it("reports a detail whose phrase isn't exactly in its verse, or overlaps another's", () => {
    const at = (index: number) => copyNotice(index);
    expect(check((copy) => ((at(0)(copy) as { phrase: string }).phrase = "Lord, if thou hadst been here"))).toBe("");
    expect(check((copy) => ((at(0)(copy) as { phrase: string }).phrase = "lord, if thou hadst been here"))).toMatch(/doesn't appear exactly in verse 32/);
    expect(check((copy) => ((at(0)(copy) as { verse: number }).verse = 40))).toMatch(/verse 40 isn't in/);
    expect(check((copy) => (copy.notice = [...copy.notice!, { text: "Again.", verse: 35, phrase: "wept" }]))).toMatch(/overlaps another detail/);
  });

  it("reports a witness that repeats the session's own scripture", () => {
    expect(check((copy) => (copy.witness!.sourceId = copy.sourceId))).toMatch(/different scripture/);
  });
});
