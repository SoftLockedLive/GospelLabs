/**
 * Dashboard suggestions: which guided investigation to offer next, and where
 * a learner is in the ones they've started. Pure functions over lightweight
 * content summaries and the learner's own records, so the dashboard never
 * needs the full content in the browser.
 *
 * Suggestions favor, in order:
 *   1. investigations not started yet (completed ones come after, to revisit);
 *   2. ones related to concepts in the learner's recent discoveries;
 * and vary the themes in the list. Nothing here measures how much or how well
 * someone studies: no counts, scores, or streaks influence a suggestion.
 */
import type { DiscoveryCard, StudyProgress } from "./user-data";
import { parseNodeRef, type NodeRef, type PrimaryQuestion } from "./vocabulary";

/** What the dashboard knows about an investigation (built on the server from the full content). */
export interface InvestigationSummary {
  id: string;
  title: string;
  question: string;
  hook: string;
  theme: string;
  primaryQuestion?: PrimaryQuestion;
  estimatedMinutes: number;
  /** Main-path steps in order. */
  steps: readonly { id: string }[];
  /** Steps taken off the path → the step saved progress on them resumes at (see retiredSteps in the content). */
  resumeAt: Readonly<Record<string, string>>;
  /** Number of side questions (branches) offered. */
  branches: number;
  /** Concept, vocabulary, and attribute nodes this investigation works with ("kind:id"). */
  related: readonly NodeRef[];
}

/** Node kinds that make two studies "related" (scripture refs are too specific to suggest by). */
const RELATED_KINDS = new Set(["concept", "vocabulary", "attribute"]);

const isRelatedRef = (ref: string) => {
  const parsed = parseNodeRef(ref);
  return parsed !== null && RELATED_KINDS.has(parsed.kind);
};

export interface StudyPositionSummary {
  /** 1-based step number on the session's path. */
  step: number;
  total: number;
  /** Steps on the path completed (or deliberately moved past). */
  completed: number;
  /** True while the learner is exploring a side question. */
  inBranch: boolean;
}

/**
 * Where the learner is: "step n of m" on the path. While in a side question, the step they'll return to. A step
 * taken off the path counts as the step it resumes at; a step that no longer exists at all places the learner
 * after the steps they've done.
 */
export function studyPosition(progress: StudyProgress, investigation: Pick<InvestigationSummary, "steps" | "resumeAt">): StudyPositionSummary {
  const path = investigation.steps;
  const inBranch = progress.position.branchId !== undefined;
  const stepId = inBranch ? (progress.returnTo ?? progress.position.stepId) : progress.position.stepId;
  const completed = path.filter((step) => {
    const state = progress.steps[step.id];
    return state?.status === "complete" || state?.skipped === true;
  }).length;

  const last = Math.max(path.length - 1, 0);
  const find = (id: string | undefined) => path.findIndex((step) => step.id === id);
  let index = find(stepId);
  if (index < 0) index = find(investigation.resumeAt[stepId]);
  if (index < 0) index = Math.min(completed, last);
  return { step: path.length === 0 ? 0 : index + 1, total: path.length, completed, inBranch };
}

/** Investigations the learner has started and not finished, most recently studied first. */
export function inProgressInvestigations<T extends Pick<InvestigationSummary, "id">>(
  progress: readonly StudyProgress[],
  investigations: readonly T[],
): { investigation: T; progress: StudyProgress }[] {
  const byId = new Map(investigations.map((investigation) => [investigation.id, investigation]));
  return progress
    .filter((record) => !record.completedAt && byId.has(record.id))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map((record) => ({ investigation: byId.get(record.id)!, progress: record }));
}

export type SuggestionReason =
  /** Shares a concept with a recent discovery; `label` names it. */
  | { kind: "related"; ref: NodeRef; label: string }
  /** Not started. */
  | { kind: "new" }
  /** Completed before; worth revisiting (perhaps at another difficulty). */
  | { kind: "revisit" };

export interface Suggestion<T extends InvestigationSummary = InvestigationSummary> {
  investigation: T;
  reason: SuggestionReason;
}

export interface SuggestionInput<T extends InvestigationSummary> {
  investigations: readonly T[];
  progress: readonly StudyProgress[];
  /** The learner's Discovery Cards (any order). Only the most recent few are used. */
  discoveries: readonly Pick<DiscoveryCard, "createdAt" | "concepts" | "connections">[];
  /** How many to return. Defaults to 3. */
  limit?: number;
  /** Also leave these out (e.g. the one already offered as the primary action). */
  exclude?: readonly string[];
}

/** How many recent Discovery Cards inform relatedness. */
export const RECENT_DISCOVERY_WINDOW = 5;
/** Each older card counts a little less. */
const RECENCY_DECAY = 0.75;

const TIER_NOT_STARTED = 100;
const RELATED_WEIGHT = 10;
const SAME_THEME_PENALTY = 6;

/** Concepts in recent discoveries, weighted by recency, with the label the card recorded. */
export function recentConcepts(
  discoveries: SuggestionInput<InvestigationSummary>["discoveries"],
  window = RECENT_DISCOVERY_WINDOW,
): Map<NodeRef, { weight: number; label: string }> {
  const recent = [...discoveries].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, window);
  const concepts = new Map<NodeRef, { weight: number; label: string }>();
  recent.forEach((card, index) => {
    const weight = RECENCY_DECAY ** index;
    const nodes = [...card.concepts, ...card.connections.flatMap((connection) => [connection.from, connection.to])];
    const seen = new Set<string>();
    for (const node of nodes) {
      if (!isRelatedRef(node.ref) || seen.has(node.ref)) continue;
      seen.add(node.ref);
      const current = concepts.get(node.ref);
      concepts.set(node.ref, { weight: (current?.weight ?? 0) + weight, label: current?.label ?? node.label });
    }
  });
  return concepts;
}

/**
 * Investigations to suggest, best first. In-progress investigations are left
 * out (the dashboard offers to continue them instead).
 */
export function suggestInvestigations<T extends InvestigationSummary>(input: SuggestionInput<T>): Suggestion<T>[] {
  const limit = input.limit ?? 3;
  const progressById = new Map(input.progress.map((record) => [record.id, record]));
  const excluded = new Set(input.exclude ?? []);
  const concepts = recentConcepts(input.discoveries);

  const candidates = input.investigations
    .map((investigation, order) => {
      const record = progressById.get(investigation.id);
      if (excluded.has(investigation.id) || (record && !record.completedAt)) return null;
      const notStarted = !record;
      let related = 0;
      let strongest: { ref: NodeRef; label: string; weight: number } | undefined;
      for (const ref of new Set(investigation.related)) {
        const concept = concepts.get(ref);
        if (!concept) continue;
        related += concept.weight;
        if (!strongest || concept.weight > strongest.weight) strongest = { ref, ...concept };
      }
      const score = (notStarted ? TIER_NOT_STARTED : 0) + related * RELATED_WEIGHT;
      const reason: SuggestionReason = strongest
        ? { kind: "related", ref: strongest.ref, label: strongest.label }
        : notStarted
          ? { kind: "new" }
          : { kind: "revisit" };
      return { investigation, score, order, reason };
    })
    .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null);

  // Greedy pick with a penalty for repeating a theme, so the list stays varied.
  const picked: typeof candidates = [];
  const themeCounts = new Map<string, number>();
  const remaining = [...candidates];
  while (picked.length < limit && remaining.length > 0) {
    let best = 0;
    let bestScore = -Infinity;
    remaining.forEach((candidate, index) => {
      const adjusted = candidate.score - (themeCounts.get(themeKey(candidate.investigation.theme)) ?? 0) * SAME_THEME_PENALTY;
      if (adjusted > bestScore || (adjusted === bestScore && candidate.order < remaining[best].order)) {
        best = index;
        bestScore = adjusted;
      }
    });
    const [choice] = remaining.splice(best, 1);
    picked.push(choice);
    const key = themeKey(choice.investigation.theme);
    themeCounts.set(key, (themeCounts.get(key) ?? 0) + 1);
  }
  return picked.map(({ investigation, reason }) => ({ investigation, reason }));
}

const themeKey = (theme: string) => theme.trim().toLowerCase();

/** A short, honest line explaining a suggestion. */
export function describeReason(reason: SuggestionReason): string {
  switch (reason.kind) {
    case "related":
      return `Builds on ${reason.label}, from your recent discoveries`;
    case "new":
      return "Something new to explore";
    case "revisit":
      return "Studied before · worth revisiting";
  }
}
