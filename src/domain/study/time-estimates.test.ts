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
  CASE_FILE_MINUTES_RANGE,
  caseFileMinutes,
  estimateCaseFile,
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
    steps: [step(), step()],
    discovery: { keyIdeas: [] },
  };

  it("reads a passage once, the first time it's open under an activity, and adds each activity's seconds", () => {
    expect(estimateInvestigation(base).minutes).toBeCloseTo(1 + (2 * ACTIVITY_SECONDS.clue) / 60, 5);
  });

  it("doesn't count a step's folded introduction, hints, or explanation", () => {
    const folded = { ...base, steps: [step({ intro: words(500), activity: { type: "clue", sourceIds: [], hints: [words(500)], explanation: words(500) } })] };
    expect(estimateInvestigation(folded).words).toBe(0);
  });

  it("rounds labels to five minutes, never below five", () => {
    expect(investigationMinutes(base)).toBe(5);
    expect(investigationMinutes({ ...base, steps: [], sources: [] })).toBe(5);
  });
});

describe("estimateConnectMoment", () => {
  const base = { sourceId: "s", intro: "", notice: [], insights: [], phrases: [], ponder: [] };

  it("reads at the Connect pace and adds the pause", () => {
    expect(estimateConnectMoment({ ...base, intro: words(CONNECT_READING_WPM) }, {}).minutes).toBeCloseTo(1 + CONNECT_SECONDS.pause / 60, 5);
  });

  it("counts the passage, one phrase and one question, and nothing under Go deeper", () => {
    const sources = { s: { verses: [{ text: words(CONNECT_READING_WPM / 2) }] }, w: { verses: [{ text: words(600) }] } };
    const phrase = { verse: 1, phrase: "word", prompt: words(CONNECT_READING_WPM / 2 - 1) };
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
    // Half a minute's words of scripture and half of the phrase: one minute; then the reflection, the question, and the pause.
    expect(minutes).toBeCloseTo(1 + (CONNECT_SECONDS.reflection + CONNECT_SECONDS.question + CONNECT_SECONDS.pause) / 60, 5);
  });

  it("counts what the session's moment shows: more phrases and questions, and the witness's note and verses", () => {
    const sources = { s: { verses: [{ text: "" }] }, w: { verses: [{ text: words(CONNECT_READING_WPM / 2) }] } };
    const phrase = { verse: 1, phrase: "word", prompt: "" };
    const session = { ...base, phrases: [phrase, phrase, phrase], ponder: ["", "", ""], witness: { sourceId: "w", note: words(CONNECT_READING_WPM / 2 - 2) } };
    const { minutes } = estimateConnectMoment({ ...session, moment: { phrases: 2, questions: 3, witness: true } }, sources);
    // The two phrases shown (a word each) and the witness: one minute; then two reflections, three questions, and the pause.
    expect(minutes).toBeCloseTo(1 + (2 * CONNECT_SECONDS.reflection + 3 * CONNECT_SECONDS.question + CONNECT_SECONDS.pause) / 60, 5);
  });
});

describe("case files", () => {
  it.each(STUDY_CONTENT.caseFiles.map((caseFile) => [caseFile.id, caseFile] as const))("%s takes about 10–15 minutes", (_, caseFile) => {
    const { minutes } = estimateCaseFile(caseFile);
    expect(minutes).toBeGreaterThanOrEqual(CASE_FILE_MINUTES_RANGE[0]);
    expect(minutes).toBeLessThanOrEqual(CASE_FILE_MINUTES_RANGE[1]);
  });

  it("there are case files to check", () => {
    expect(STUDY_CONTENT.caseFiles.length).toBeGreaterThanOrEqual(3);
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
      "Investigations (Medium)".padEnd(34) + "Time".padEnd(8) + "Shown".padEnd(10) + "Steps  Words",
    ];
    for (const investigation of STUDY_CONTENT.investigations) {
      const estimate = estimateInvestigation(investigation);
      lines.push(
        `  ${investigation.id}`.padEnd(34) +
          clock(estimate.minutes).padEnd(8) +
          `${investigation.estimatedMinutes} min`.padEnd(10) +
          `${String(investigation.steps.length).padEnd(7)}${estimate.words}`,
      );
    }
    lines.push("", "Connect moments".padEnd(48) + "Time".padEnd(8) + "Words  Review");
    for (const session of STUDY_CONTENT.connectSessions) {
      const estimate = estimateConnectMoment(session, STUDY_CONTENT.sources);
      lines.push(`  ${session.id} (${session.format})`.padEnd(48) + clock(estimate.minutes).padEnd(8) + `${String(estimate.words).padEnd(7)}${session.reviewStatus}`);
    }
    lines.push("", "Case files".padEnd(34) + "Time".padEnd(8) + "Shown".padEnd(10) + "Words");
    for (const caseFile of STUDY_CONTENT.caseFiles) {
      const estimate = estimateCaseFile(caseFile);
      lines.push(`  ${caseFile.id}`.padEnd(34) + clock(estimate.minutes).padEnd(8) + `${caseFileMinutes(caseFile)} min`.padEnd(10) + estimate.words);
    }
    process.stdout.write(`${lines.join("\n")}\n\n`);
    expect(lines.length).toBeGreaterThan(4);
  });
});
