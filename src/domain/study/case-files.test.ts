/** Case files (4.4): the shipped content against the registry's rules, progress on the board, and the card. */
import { describe, expect, it } from "vitest";
import { CASE_FILES } from "@/content/case-files";
import { RAW_STUDY_CONTENT, STUDY_CONTENT } from "@/lib/study-content";
import { canConnect, caseDiscoveryCard, caseProgress, demonstratedCaseActivities, findCaseCard, newCaseExploration } from "./case-files";
import { buildContentRegistry } from "./content-registry";
import { caseFileActivities } from "./content-schema";
import { withActivityState } from "./explorer";
import { discoveryCardSchema, discoveryDataVersion } from "./user-data";

const [caseFile] = STUDY_CONTENT.caseFiles;
const issuesWith = (changed: Record<string, unknown>) =>
  buildContentRegistry({ ...RAW_STUDY_CONTENT, caseFiles: { ...CASE_FILES, [caseFile.id]: changed } }).issues.map((issue) => issue.message).join("\n");

describe("shipped case files", () => {
  it("are three, each an AI draft with three to five passages, ending on a conclusion", () => {
    expect(STUDY_CONTENT.caseFiles).toHaveLength(3);
    for (const item of STUDY_CONTENT.caseFiles) {
      expect(item.reviewStatus).toBe("ai-draft");
      expect(item.evidence.length).toBeGreaterThanOrEqual(3);
      expect(item.evidence.length).toBeLessThanOrEqual(5);
      expect(item.evidence.every((evidence) => evidence.activity.type === "compare")).toBe(true);
      expect(item.connect.type).toBe("evidence-connect");
      expect(item.conclusion.type).toBe("build-principle");
    }
  });

  it("mark every passage with all three verdicts across the case, so reading decides each one", () => {
    for (const item of STUDY_CONTENT.caseFiles) {
      const verdicts = new Set(item.evidence.flatMap((evidence) => evidence.activity.perspectives.map((perspective) => perspective.verdict)));
      expect([...verdicts].sort(), item.id).toEqual(["beyond", "contradicted", "supported"]);
    }
  });
});

describe("case file checks", () => {
  const raw = () => structuredClone(CASE_FILES[caseFile.id]) as typeof caseFile;

  it("refuse an evidence activity that cites another passage", () => {
    const changed = raw();
    changed.evidence[0].activity.sourceIds = [changed.evidence[1].sourceId];
    expect(issuesWith(changed)).toMatch(/its activity's sourceIds must be just/);
  });

  it("refuse a conclusion that cites a source outside the evidence, and an unknown concept", () => {
    const changed = raw();
    changed.conclusion.sourceIds = ["alma-7-11-13"];
    changed.concepts = ["not-a-concept"];
    const issues = issuesWith(changed);
    expect(issues).toMatch(/isn't one of the case's evidence/);
    expect(issues).toMatch(/unknown concept "not-a-concept"/);
  });

  it("refuse a passage used twice", () => {
    const changed = raw();
    changed.evidence[1].sourceId = changed.evidence[0].sourceId;
    expect(issuesWith(changed)).toMatch(/needs its own passage/);
  });
});

describe("progress on the board", () => {
  const now = "2026-12-01T10:00:00.000Z";
  const done = (ids: readonly string[], revealed: string[] = []) =>
    ids.reduce((record, id) => withActivityState(record, id, { attempts: 1, hintsShown: 0, revealed: revealed.includes(id), completed: true }, now), newCaseExploration(caseFile.id, now));

  it("starts at the first passage, opens Put it together once every passage is marked, then the conclusion", () => {
    expect(caseProgress(caseFile, undefined)).toEqual({ marked: [], connected: false, concluded: false, next: caseFile.evidence[0].id });
    const evidence = caseFile.evidence.map((item) => item.activity.id);
    const marked = caseProgress(caseFile, done(evidence.slice(1)));
    expect(marked.next).toBe(caseFile.evidence[0].id);
    expect(canConnect(marked, caseFile.evidence.length)).toBe(false);
    const all = caseProgress(caseFile, done(evidence));
    expect(canConnect(all, caseFile.evidence.length)).toBe(true);
    expect(all.next).toBe("connect");
    expect(caseProgress(caseFile, done([...evidence, caseFile.connect.id])).next).toBe("conclusion");
    expect(caseProgress(caseFile, done(caseFileActivities(caseFile).map((activity) => activity.id)))).toMatchObject({ concluded: true, next: null });
  });

  it("counts only what the learner worked out as demonstrated", () => {
    const ids = caseFileActivities(caseFile).map((activity) => activity.id);
    expect(demonstratedCaseActivities(caseFile, done(ids, [ids[0]]))).toEqual(ids.slice(1));
  });
});

describe("the Discovery Card", () => {
  it("keeps the question, the passages and the summary, stamped 3 so versions 4.0–4.3 keep it as stored", () => {
    const sources = caseFile.evidence.map((item) => STUDY_CONTENT.sources.get(item.sourceId)!);
    const card = caseDiscoveryCard({ caseFile, sources, labelFor: (ref) => `Label ${ref}`, demonstrated: true, id: "card-1", now: new Date("2026-12-01T10:00:00Z") });
    expect(discoveryCardSchema.safeParse(card).success).toBe(true);
    expect(card).toMatchObject({
      dataVersion: 3,
      origin: { kind: "case-file", contentId: caseFile.id },
      title: caseFile.title,
      question: caseFile.question,
      summary: caseFile.discovery.summary,
    });
    expect(card.sources.map((source) => source.id)).toEqual(caseFile.evidence.map((item) => item.sourceId));
    expect(card.concepts.every((concept) => concept.demonstrated)).toBe(true);
    expect(discoveryDataVersion(card)).toBe(3);
    expect(findCaseCard([card], caseFile.id)).toBe(card);
    expect(findCaseCard([card], "other")).toBeUndefined();
  });
});
