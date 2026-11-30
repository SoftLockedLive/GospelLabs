/**
 * Case files (4.4): what the learner has done on one, and the Discovery Card it ends on.
 *
 * Progress lives in one Exploration per case file (kind "case-file", stamped 2 so versions before 4.4 keep it as
 * stored): each activity's state in `activityStates` (as Scripture Explorer keeps its activities), and the finished
 * ones in `completedActivities`. Nothing is scored: the board shows only which passages are marked.
 */
import { snapshotSource } from "./cards/common";
import { caseFileActivities, type CaseFile, type Source } from "./content-schema";
import { activityStates } from "./explorer";
import { discoveryDataVersion, explorationId, type DiscoveryCard, type Exploration } from "./user-data";
import type { NodeRef } from "./vocabulary";

export const caseExplorationId = (caseId: string) => explorationId("case-file", caseId);

export function newCaseExploration(caseId: string, now: string): Exploration {
  return {
    id: caseExplorationId(caseId),
    kind: "case-file",
    contentId: caseId,
    firstAt: now,
    updatedAt: now,
    completedActivities: [],
    vocabulary: [],
    highlights: [],
    note: "",
  };
}

/** Where the learner is on the board. */
export interface CaseProgress {
  /** Evidence ids whose passage has been marked (worked out, shown, or skipped). */
  marked: string[];
  /** Put it together is done. */
  connected: boolean;
  /** The conclusion is built: the case is finished. */
  concluded: boolean;
  /** The next thing to do: an evidence id, "connect", "conclusion", or null when finished. */
  next: string | null;
}

export function caseProgress(caseFile: Pick<CaseFile, "evidence" | "connect" | "conclusion">, exploration: Pick<Exploration, "completedActivities"> | undefined): CaseProgress {
  const done = new Set(exploration?.completedActivities ?? []);
  const marked = caseFile.evidence.filter((item) => done.has(item.activity.id)).map((item) => item.id);
  const connected = done.has(caseFile.connect.id);
  const concluded = done.has(caseFile.conclusion.id);
  const unmarked = caseFile.evidence.find((item) => !done.has(item.activity.id));
  const next = unmarked ? unmarked.id : !connected ? "connect" : !concluded ? "conclusion" : null;
  return { marked, connected, concluded, next };
}

/** True once every passage is marked, so Put it together can open. The conclusion waits for Put it together. */
export const canConnect = (progress: CaseProgress, evidenceCount: number) => progress.marked.length >= evidenceCount;

/** Activities the learner worked out themselves: not shown, not skipped. */
export function demonstratedCaseActivities(caseFile: Pick<CaseFile, "evidence" | "connect" | "conclusion">, exploration: Exploration | undefined): string[] {
  if (!exploration) return [];
  const states = activityStates(exploration);
  return caseFileActivities(caseFile)
    .map((activity) => activity.id)
    .filter((id) => exploration.completedActivities.includes(id) && !states[id]?.revealed && !(states[id] as { skipped?: boolean } | undefined)?.skipped);
}

interface CaseCardInput {
  caseFile: CaseFile;
  /** The case's evidence sources, in order. */
  sources: readonly Source[];
  /** Labels for the case's concepts. */
  labelFor: (ref: NodeRef) => string;
  /** True when the learner built the conclusion themselves (not shown). */
  demonstrated: boolean;
  id: string;
  now: Date;
}

/**
 * The Discovery Card a finished case file creates: the question, the evidence passages, Gospel Labs' summary
 * (labeled as suggested), and the concepts, marked as discovered only if the learner built the conclusion.
 * Stamped 3 (see discoveryDataVersion): versions 4.0–4.3 read cards up to 2 and don't know the "case-file" origin.
 */
export function caseDiscoveryCard({ caseFile, sources, labelFor, demonstrated, id, now }: CaseCardInput): DiscoveryCard {
  const at = now.toISOString();
  return {
    id,
    dataVersion: discoveryDataVersion({ origin: { kind: "case-file" } }),
    createdAt: at,
    updatedAt: at,
    origin: { kind: "case-file", contentId: caseFile.id, contentVersion: caseFile.contentVersion },
    title: caseFile.title,
    question: caseFile.question,
    summary: caseFile.discovery.summary,
    sources: sources.map(snapshotSource),
    concepts: caseFile.concepts.map((conceptId) => {
      const ref = `concept:${conceptId}` as NodeRef;
      return { ref, label: labelFor(ref), demonstrated };
    }),
    connections: [],
    highlights: [],
    notes: "",
  };
}

/** The card already saved from this case file, if any (the oldest, if an import brought in more than one). */
export function findCaseCard<T extends Pick<DiscoveryCard, "origin" | "createdAt">>(cards: readonly T[], caseId: string): T | undefined {
  return cards
    .filter((card) => card.origin.kind === "case-file" && card.origin.contentId === caseId)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
}
