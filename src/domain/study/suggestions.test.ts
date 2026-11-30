import { describe, expect, it } from "vitest";
import {
  describeReason,
  inProgressInvestigations,
  recentConcepts,
  studyPosition,
  suggestInvestigations,
  type InvestigationSummary,
} from "./suggestions";
import type { DiscoveryCard, StudyProgress } from "./user-data";
import type { NodeRef } from "./vocabulary";

const T0 = "2026-10-01T12:00:00.000Z";
const at = (day: number) => `2026-10-${String(day).padStart(2, "0")}T12:00:00.000Z`;

function investigation(id: string, overrides: Partial<InvestigationSummary> = {}): InvestigationSummary {
  return {
    id,
    title: `Title ${id}`,
    question: `Question ${id}?`,
    hook: "Why it matters.",
    theme: "Jesus Christ",
    estimatedMinutes: 15,
    // "b" was taken off the path (it came between "a" and "c").
    steps: [{ id: "a" }, { id: "c" }, { id: "d" }],
    resumeAt: { b: "a" },
    branches: 1,
    related: [],
    ...overrides,
  };
}

function progress(id: string, overrides: Partial<StudyProgress> = {}): StudyProgress {
  return {
    id,
    contentVersion: 1,
    startedAt: T0,
    updatedAt: T0,
    difficulty: "medium",
    position: { stepId: "a" },
    steps: {},
    visitedBranches: [],
    ...overrides,
  };
}

type CardInput = Pick<DiscoveryCard, "createdAt" | "concepts" | "connections">;
function card(createdAt: string, concepts: [NodeRef, string][], connections: CardInput["connections"] = []): CardInput {
  return { createdAt, concepts: concepts.map(([ref, label]) => ({ ref, label, demonstrated: true })), connections };
}

const step = (status: "started" | "complete", extra: object = {}) => ({
  status,
  difficulty: "medium" as const,
  attempts: 0,
  hintsShown: 0,
  revealed: false,
  skipped: false,
  updatedAt: T0,
  ...extra,
});

describe("studyPosition", () => {
  const item = investigation("x");

  it("reports step n of m on the path, whatever length was saved before 4.3", () => {
    const record = progress("x", { position: { stepId: "c" }, steps: { a: step("complete") } });
    expect(studyPosition(record, item)).toEqual({ step: 2, total: 3, completed: 1, inBranch: false });
    expect(studyPosition({ ...record, length: "deep" }, item)).toEqual(studyPosition({ ...record, length: "quick" }, item));
  });

  it("counts skipped steps as moved past", () => {
    const record = progress("x", { position: { stepId: "d" }, steps: { a: step("complete"), c: step("started", { skipped: true }) } });
    expect(studyPosition(record, item)).toMatchObject({ step: 3, completed: 2 });
  });

  it("uses the step to return to while in a side question", () => {
    const record = progress("x", { position: { stepId: "q1", branchId: "side" }, returnTo: "c" });
    expect(studyPosition(record, item)).toMatchObject({ step: 2, inBranch: true });
  });

  it("places a step taken off the path at the step it resumes at", () => {
    expect(studyPosition(progress("x", { position: { stepId: "b" }, steps: { a: step("complete") } }), item)).toMatchObject({ step: 1, total: 3 });
    expect(studyPosition(progress("x", { position: { stepId: "q1", branchId: "side" }, returnTo: "b" }), item)).toMatchObject({ step: 1, inBranch: true });
  });

  it("places a step that no longer exists after the completed steps", () => {
    const record = progress("x", { position: { stepId: "gone" }, steps: { a: step("complete"), c: step("complete") } });
    expect(studyPosition(record, item)).toMatchObject({ step: 3 });
  });
});

describe("inProgressInvestigations", () => {
  it("lists started, unfinished investigations, most recent first", () => {
    const items = [investigation("one"), investigation("two"), investigation("three")];
    const records = [
      progress("one", { updatedAt: at(2) }),
      progress("two", { updatedAt: at(5) }),
      progress("three", { updatedAt: at(9), completedAt: at(9) }),
      progress("removed-from-content", { updatedAt: at(10) }),
    ];
    expect(inProgressInvestigations(records, items).map((entry) => entry.investigation.id)).toEqual(["two", "one"]);
  });
});

describe("recentConcepts", () => {
  it("weights newer discoveries more and ignores scripture and question nodes", () => {
    const concepts = recentConcepts([
      card(at(1), [["concept:grace", "Grace"]]),
      card(at(3), [
        ["concept:atonement", "Atonement"],
        ["scripture:alma-7-11-12", "Alma 7:11–12"],
      ]),
    ]);
    expect([...concepts.keys()]).toEqual(["concept:atonement", "concept:grace"]);
    expect(concepts.get("concept:atonement")!.weight).toBeGreaterThan(concepts.get("concept:grace")!.weight);
  });

  it("includes concepts joined by a card's connections", () => {
    const connection = {
      id: "c1",
      from: { ref: "scripture:john-15-13" as NodeRef, label: "John 15:13" },
      to: { ref: "attribute:charity" as NodeRef, label: "Charity" },
      relation: "teaches" as const,
      sourceIds: ["john-15-13"],
      note: "",
      provenance: "demonstrated" as const,
    };
    expect([...recentConcepts([card(at(1), [], [connection])]).keys()]).toEqual(["attribute:charity"]);
  });
});

describe("suggestInvestigations", () => {
  it("offers investigations not started before ones already completed, and leaves out ones in progress", () => {
    const items = [investigation("done"), investigation("started"), investigation("fresh")];
    const suggestions = suggestInvestigations({
      investigations: items,
      progress: [progress("done", { completedAt: at(2) }), progress("started")],
      discoveries: [],
    });
    expect(suggestions.map((s) => s.investigation.id)).toEqual(["fresh", "done"]);
    expect(suggestions[1].reason).toEqual({ kind: "revisit" });
  });

  it("prefers investigations related to recent discoveries, and says why", () => {
    const items = [investigation("plain"), investigation("related", { related: ["concept:atonement"] })];
    const [first] = suggestInvestigations({
      investigations: items,
      progress: [],
      discoveries: [card(at(4), [["concept:atonement", "the Atonement"]])],
    });
    expect(first.investigation.id).toBe("related");
    expect(first.reason).toEqual({ kind: "related", ref: "concept:atonement", label: "the Atonement" });
  });

  it("calls one not started, with nothing related, new", () => {
    const [first] = suggestInvestigations({ investigations: [investigation("fresh")], progress: [], discoveries: [] });
    expect(first.reason).toEqual({ kind: "new" });
  });

  it("varies the themes in the list", () => {
    const items = [
      investigation("a1", { theme: "Prayer" }),
      investigation("a2", { theme: "prayer " }),
      investigation("b1", { theme: "Adversity" }),
    ];
    const suggestions = suggestInvestigations({ investigations: items, progress: [], discoveries: [] });
    expect(suggestions.map((s) => s.investigation.id)).toEqual(["a1", "b1", "a2"]);
  });

  it("keeps content order when everything else is equal, and respects the limit and exclusions", () => {
    const items = ["p", "q", "r", "s"].map((id) => investigation(id, { theme: id }));
    expect(suggestInvestigations({ investigations: items, progress: [], discoveries: [], limit: 2 }).map((s) => s.investigation.id)).toEqual([
      "p",
      "q",
    ]);
    expect(
      suggestInvestigations({ investigations: items, progress: [], discoveries: [], exclude: ["p"] }).map((s) => s.investigation.id),
    ).toEqual(["q", "r", "s"]);
  });

  it("returns nothing when there is nothing to suggest", () => {
    expect(suggestInvestigations({ investigations: [], progress: [], discoveries: [] })).toEqual([]);
  });
});

describe("describeReason", () => {
  it("explains each kind of suggestion plainly", () => {
    expect(describeReason({ kind: "related", ref: "concept:grace", label: "Grace" })).toBe("Builds on Grace, from your recent discoveries");
    expect(describeReason({ kind: "new" })).toBe("Something new to explore");
    expect(describeReason({ kind: "revisit" })).toBe("Studied before · worth revisiting");
  });
});
