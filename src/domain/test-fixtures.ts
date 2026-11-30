/** Shared builders for domain tests. */
import { RECORD_DATA_VERSION, type ChallengeResponse, type EvidenceCard, type Investigation, type TrailStepProgress } from "./investigation";

type ChallengeSnapshot = Pick<ChallengeResponse, "challengeId" | "type" | "title" | "prompt">;
type TrailStepSnapshot = Pick<TrailStepProgress, "stepId" | "title" | "question">;
type EvidenceInput = Omit<EvidenceCard, "id" | "createdAt" | "updatedAt">;

export const T0 = "2026-10-19T12:00:00.000Z";
export const T1 = "2026-10-19T12:05:00.000Z";
export const T2 = "2026-10-19T12:10:00.000Z";

/** A new, empty 1.x research project (as the retired My research created them). */
export function blankInvestigation(id = "inv-1"): Investigation {
  return {
    id,
    dataVersion: RECORD_DATA_VERSION,
    question: "",
    title: "",
    category: "",
    createdAt: T0,
    updatedAt: T0,
    currentSection: "question",
    context: "",
    subquestions: [],
    hypotheses: [],
    evidence: [],
    analysisNotes: "",
    claims: [],
    evidenceConnections: [],
    challengeResponses: [],
    trailProgress: [],
    discoveryHighlights: [],
    conclusion: "",
    remainingQuestions: "",
    reflectionNotes: "",
    christReflection: {},
    status: "investigating",
  };
}

export function evidenceInput(overrides: Partial<EvidenceInput> = {}): EvidenceInput {
  return {
    sourceType: "scripture",
    sourceTitle: "Alma 32:21",
    observation: "Faith is hoping for things not seen which are true.",
    relevance: "Defines faith.",
    tags: ["faith"],
    ...overrides,
  };
}

export function challengeSnapshot(overrides: Partial<ChallengeSnapshot> = {}): ChallengeSnapshot {
  return {
    challengeId: "observe-repeated-words",
    type: "observe",
    title: "Repeated words",
    prompt: "Which words or phrases appear more than once?",
    ...overrides,
  };
}

export const TRAIL_ID = "forgiveness-before-the-atonement";

export function trailStepSnapshot(overrides: Partial<TrailStepSnapshot> = {}): TrailStepSnapshot {
  return {
    stepId: "mark-2-sins-forgiven",
    title: "Sins forgiven in Capernaum",
    question: "What does Jesus say to the man, and how do the people respond?",
    ...overrides,
  };
}

/** Recursively freezes a value so tests fail if a reducer mutates its input. */
export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/**
 * A fully populated investigation: subquestion, hypothesis, evidence with a
 * link, claims, a connection, a discovery, a challenge response, trail notes,
 * a reflection, and a conclusion.
 */
export function richInvestigation(id: string, overrides: Partial<Investigation> = {}): Investigation {
  return {
    ...blankInvestigation(id),
    question: `Question for ${id}?`,
    title: `Investigation ${id}`,
    updatedAt: T2,
    currentSection: "analysis",
    subquestions: [{ id: "sq-1", text: "A narrower question" }],
    hypotheses: [{ id: "h-1", statement: "" }],
    evidence: [
      { ...evidenceInput({ sourceUrl: "https://example.org/a" }), id: "ev-1", createdAt: T1, updatedAt: T1 },
      { ...evidenceInput({ sourceTitle: "Ether 12:6", tags: [] }), id: "ev-2", createdAt: T1, updatedAt: T1 },
    ],
    claims: [
      { id: "cl-1", section: "analysis", statement: "", evidenceIds: ["ev-1"], createdAt: T1, updatedAt: T1 },
      { id: "cl-2", section: "conclusion", statement: "", evidenceIds: ["ev-2"], createdAt: T2, updatedAt: T2 },
    ],
    evidenceConnections: [
      {
        fromEvidenceId: "ev-1",
        toEvidenceId: "ev-2",
        relationship: "supports",
        explanation: "Both define faith.",
        id: "conn-1",
        createdAt: T2,
        updatedAt: T2,
      },
    ],
    challengeResponses: [{ ...challengeSnapshot(), id: "cr-1", response: "“Faith” appears three times.", createdAt: T2, updatedAt: T2 }],
    trailProgress: [
      {
        trailId: TRAIL_ID,
        currentStepId: "mark-2-sins-forgiven",
        steps: [{ ...trailStepSnapshot(), discoveries: "Verse 10.", explored: true, updatedAt: T2 }],
      },
    ],
    discoveryHighlights: [
      {
        title: "Faith looks forward",
        insight: "Both passages tie faith to hope.",
        evidenceIds: ["ev-1", "ev-2"],
        id: "hl-1",
        createdAt: T2,
        updatedAt: T2,
      },
    ],
    conclusion: "My own conclusion.",
    christReflection: { "learned-about-christ": "He invites rather than compels." },
    ...overrides,
  };
}
