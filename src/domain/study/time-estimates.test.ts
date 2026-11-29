/**
 * Time estimates worked out from content (time-estimates.ts).
 *
 * `npm run times` runs this file with TIMES=1 and prints every item's
 * estimate, so the owner can compare it with a stopwatch and calibrate the
 * constants.
 */
import { describe, expect, it } from "vitest";
import { STUDY_CONTENT } from "@/lib/study-content";
import {
  ACTIVITY_SECONDS,
  CONNECT_READING_WPM,
  CONNECT_SECONDS,
  estimateConnectMoment,
  estimateInvestigation,
  investigationMinutes,
  STUDY_READING_WPM,
  wordCount,
  type EstimatedInvestigation,
} from "./time-estimates";

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");

describe("wordCount", () => {
  it("counts words, keeping apostrophes inside them", () => {
    expect(wordCount("Jesus wept.")).toBe(2);
    expect(wordCount("Don’t be afraid, it’s I.")).toBe(5);
    expect(wordCount("John 11:35")).toBe(3);
  });
});

describe("estimateInvestigation", () => {
  const step = (extra: object = {}) => ({ activity: { type: "clue" as const, sourceIds: ["s"] }, ...extra });
  const base: EstimatedInvestigation = {
    question: "",
    hook: "",
    intro: "",
    sources: [{ id: "s", verses: [{ text: words(STUDY_READING_WPM) }] }],
    steps: [step(), step({ depth: "deep" })],
    discovery: { keyIdeas: [] },
  };

  it("reads a passage once, the first time it's open under an activity, and adds each activity's seconds", () => {
    const estimate = estimateInvestigation(base);
    expect(estimate.quick).toBeCloseTo(1 + ACTIVITY_SECONDS.clue / 60, 5);
    expect(estimate.deep).toBeCloseTo(1 + (2 * ACTIVITY_SECONDS.clue) / 60, 5);
  });

  it("doesn't count a step's folded introduction, hints, or explanation", () => {
    const folded = { ...base, steps: [step({ intro: words(500), activity: { type: "clue", sourceIds: [], hints: [words(500)], explanation: words(500) } })] };
    expect(estimateInvestigation(folded).quickWords).toBe(0);
  });

  it("rounds labels to five minutes, with a deep study always the longer", () => {
    expect(investigationMinutes(base)).toEqual({ quick: 5, deep: 10 });
  });
});

describe("estimateConnectMoment", () => {
  const base = { sourceId: "s", intro: "", notice: [], insights: [], phrases: [], ponder: [] };

  it("reads slowly and adds the pause", () => {
    expect(estimateConnectMoment({ ...base, intro: words(CONNECT_READING_WPM) }, {}).minutes).toBeCloseTo(1 + CONNECT_SECONDS.pause / 60, 5);
  });

  it("counts the passage, one phrase and one question, and nothing under Go deeper", () => {
    const sources = { s: { verses: [{ text: words(60) }] }, w: { verses: [{ text: words(600) }] } };
    const phrase = { verse: 1, phrase: "word", prompt: words(59) };
    const { minutes } = estimateConnectMoment(
      {
        ...base,
        phrases: [phrase, phrase, phrase],
        ponder: ["", words(500)],
        insights: [{ text: words(500), sourceIds: ["s"] }],
        witness: { sourceId: "w", note: words(300) },
      },
      sources,
    );
    // 60 words of scripture and 60 of the phrase: one minute; then the reflection, the question, and the pause.
    expect(minutes).toBeCloseTo(1 + (CONNECT_SECONDS.reflection + CONNECT_SECONDS.question + CONNECT_SECONDS.pause) / 60, 5);
  });
});

/** "4:30" */
const clock = (minutes: number) => {
  const seconds = Math.round(minutes * 60);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

describe.runIf(process.env.TIMES)("npm run times", () => {
  it("prints every item's estimate", () => {
    const lines = [
      "",
      "Estimates worked out from the content (src/domain/study/time-estimates.ts). Time a few real runs and adjust the constants there.",
      "",
      "Investigations (Medium)".padEnd(34) + "Quick".padEnd(36) + "Deep",
    ];
    for (const investigation of STUDY_CONTENT.investigations) {
      const estimate = estimateInvestigation(investigation);
      const shown = investigation.estimatedMinutes;
      lines.push(
        `  ${investigation.id}`.padEnd(34) +
          `${clock(estimate.quick)} → “${shown.quick} min”, ${estimate.quickWords} words`.padEnd(36) +
          `${clock(estimate.deep)} → “${shown.deep} min”, ${estimate.deepWords} words`,
      );
    }
    lines.push("", "Connect moments".padEnd(48) + "Time".padEnd(8) + "Words  Review");
    for (const session of STUDY_CONTENT.connectSessions) {
      const estimate = estimateConnectMoment(session, STUDY_CONTENT.sources);
      lines.push(`  ${session.id} (${session.format})`.padEnd(48) + clock(estimate.minutes).padEnd(8) + `${String(estimate.words).padEnd(7)}${session.reviewStatus}`);
    }
    process.stdout.write(`${lines.join("\n")}\n\n`);
    expect(lines.length).toBeGreaterThan(4);
  });
});
