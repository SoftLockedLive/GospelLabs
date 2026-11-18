/**
 * Connect with Christ sessions: about 8–10 unhurried minutes each, from
 * scripture to dwell on (phrases read one at a time and another witness)
 * rather than more commentary. Also checks the registry's rules for phrases
 * and witnesses.
 */
import { describe, expect, it } from "vitest";
import rawConnect from "@/content/connect/sessions.json";
import { STUDY_CONTENT } from "@/lib/study-content";
import { CONNECT_READING_WPM, CONNECT_SECONDS, connectMinutes } from "./connect";
import { buildContentRegistry, normalizeVerseText } from "./content-registry";
import { CONNECT_FORMATS, noticesAt, noticesListed, type ConnectSession } from "./content-schema";
import { SAMPLE_CONTENT } from "./test-fixtures";

const sessions = STUDY_CONTENT.connectSessions;
const sources = STUDY_CONTENT.sources;

/** The 15 sessions written for this release; they wait as drafts until the owner reviews their doctrine. */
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

describe("connectMinutes", () => {
  const base = { sourceId: "s", intro: "", notice: [], insights: [], phrases: [], ponder: [] } satisfies Partial<ConnectSession>;
  const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");

  it("reads at an unhurried pace and adds the pause", () => {
    const minutes = connectMinutes({ ...base, intro: words(CONNECT_READING_WPM) }, {});
    expect(minutes).toBeCloseTo(1 + CONNECT_SECONDS.pause / 60, 5);
  });

  it("counts the scripture, the witness, and time to stay with each phrase and question", () => {
    const verses = { s: { verses: [{ text: words(60) }] }, w: { verses: [{ text: words(60) }] } };
    const minutes = connectMinutes(
      {
        ...base,
        phrases: [{ verse: 1, phrase: "", prompt: "" }, { verse: 1, phrase: "", prompt: "" }],
        witness: { sourceId: "w", note: "" },
        ponder: ["", ""],
        prayer: "",
      },
      verses,
    );
    // 120 words of scripture, 2 phrases, 2 questions, the pause; an empty prayer adds nothing.
    expect(minutes).toBeCloseTo(1 + (2 * CONNECT_SECONDS.phrase + 2 * CONNECT_SECONDS.ponder + CONNECT_SECONDS.pause) / 60, 5);
  });
});

describe("Connect sessions", () => {
  const all = rawConnect.sessions;

  it("offers 30 sessions, 10 in each format", () => {
    expect(all).toHaveLength(30);
    for (const format of CONNECT_FORMATS) expect(all.filter((session) => session.format === format)).toHaveLength(10);
  });

  it("keeps the 15 new sessions as drafts until they're reviewed", () => {
    for (const session of all) expect(session.status, session.id).toBe(NEW_SESSIONS.includes(session.id) ? "draft" : "ready");
  });

  it("takes about 8–10 unhurried minutes each", () => {
    for (const session of sessions) {
      const minutes = connectMinutes(session, sources);
      expect(minutes, `${session.id}: ${minutes.toFixed(1)} min`).toBeGreaterThanOrEqual(8);
      expect(minutes, `${session.id}: ${minutes.toFixed(1)} min`).toBeLessThanOrEqual(10);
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
    const chapters = sessions.map((session) => sources.get(session.sourceId)?.label.replace(/:.*$/, ""));
    expect(new Set(chapters).size).toBe(chapters.length);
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

  it("open from their phrase in the verse in every ready See Christ session, unless they quote a verse that isn't shown", () => {
    for (const session of sessions.filter((s) => s.format === "see" && s.status === "ready")) {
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
