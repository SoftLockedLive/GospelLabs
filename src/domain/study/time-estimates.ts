/**
 * How long study content takes, worked out from the content itself instead of
 * typed in by hand: the words a learner reads by default, at a reading pace,
 * plus a few seconds for each thing they do (an activity, a phrase to stay
 * with, a question to ponder).
 *
 * THESE CONSTANTS ARE GUESSES. They must be calibrated with real timings: time
 * a few people (the owner first) with a stopwatch, compare with
 * `npm run times`, which prints every item's estimate, and adjust the numbers
 * here. Every estimate in the app follows.
 *
 * Imports only types and connect-moment.ts (itself type-only), so the content schema can use this without an
 * import cycle.
 */
import type { ActivityType, ConnectSession } from "./content-schema";
import { connectMoment } from "./connect-moment";

// --- Constants (calibrate these) ----------------------------------------------

/** Words a minute for an investigation: reading on a phone, with scripture. */
export const STUDY_READING_WPM = 180;

/** Seconds to work an activity once its words are read: thinking, tapping, sometimes a second try. */
export const ACTIVITY_SECONDS: Record<ActivityType, number> = {
  "evidence-connect": 75,
  clue: 45,
  "build-principle": 75,
  compare: 75,
  "scripture-connect": 60,
  "vocab-match": 60,
  sort: 60,
  highlight: 45,
  reflect: 60,
};

/** Words a minute for Connect with Christ, which asks to be read slowly. */
export const CONNECT_READING_WPM = 120;

/** Seconds a Connect moment gives each part beyond reading it. */
export const CONNECT_SECONDS = {
  /** Staying with the moment's phrase. */
  reflection: 30,
  /** Pondering its question. */
  question: 30,
  /** The optional "Take a moment" pause. */
  pause: 60,
  /** The optional invitation to pray. */
  prayer: 60,
} as const;

/** Investigation labels are rounded to this many minutes ("about 15 min"). */
export const STUDY_MINUTES_ROUNDING = 5;

// --- Counting -------------------------------------------------------------------

/** Words in a piece of text: letters and digits, with apostrophes inside words. */
export const wordCount = (text: string) => (text.match(/[\p{L}\p{N}’']+/gu) ?? []).length;

/**
 * Keys that hold ids, settings (a step's phase, method, and depth), answers, text shown only on request
 * (hints, wrong-answer feedback, and the explanation, behind "Why it fits" once an answer is worked out),
 * or Map connections (on the card).
 */
const SKIP = new Set([
  "id",
  "ids",
  "sourceIds",
  "passages",
  "concepts",
  "connections",
  "correct",
  "url",
  "hints",
  "feedback",
  "explanation",
  "review",
  "reviewStatus",
  "answer",
  "target",
  "targets",
  "verdict",
  "phase",
  "method",
  "depth",
  "type",
]);

/** Words in every learner-facing string under `value`. */
function countAll(value: unknown): number {
  if (typeof value === "string") return wordCount(value);
  if (Array.isArray(value)) return value.reduce((sum: number, item) => sum + countAll(item), 0);
  if (value && typeof value === "object") {
    return Object.entries(value).reduce((sum, [key, item]) => (SKIP.has(key) ? sum : sum + countAll(item)), 0);
  }
  return 0;
}

/** Only the words of a source are read, so lighter objects than whole sources are fine. */
type VerseSource = { verses?: readonly { text: string }[]; excerpt?: string };
type SourceLookup = ReadonlyMap<string, VerseSource> | Readonly<Record<string, VerseSource>>;

const lookup = (sources: SourceLookup, id: string): VerseSource | undefined =>
  sources instanceof Map ? sources.get(id) : (sources as Readonly<Record<string, VerseSource>>)[id];

const verseWords = (source: VerseSource | undefined) =>
  (source?.verses ?? []).reduce((sum, verse) => sum + wordCount(verse.text), 0) + (source?.excerpt ? wordCount(source.excerpt) : 0);

// --- Investigations ---------------------------------------------------------------

interface EstimatedActivity {
  type: ActivityType;
  sourceIds?: readonly string[];
  passages?: readonly string[];
}

interface EstimatedStep {
  depth?: "core" | "deep";
  intro?: string;
  activities?: Partial<Record<string, EstimatedActivity | undefined>>;
  activity?: EstimatedActivity;
}

/** The fields of an investigation the estimate reads. */
export interface EstimatedInvestigation {
  question: string;
  hook: string;
  intro: string;
  sources: readonly (VerseSource & { id: string })[];
  steps: readonly EstimatedStep[];
  branches?: readonly { question: string; intro: string; returnNote?: string; steps: readonly EstimatedStep[] }[];
  discovery: { keyIdeas: readonly string[] };
}

export interface InvestigationEstimate {
  /** Unrounded minutes for a quick study (the core steps) and a deep one (every step and side question). */
  quick: number;
  deep: number;
  /** Words read by default in each. */
  quickWords: number;
  deepWords: number;
}

/** The activity a step shows at Medium, the level the estimate assumes. */
const mediumActivity = (step: EstimatedStep) => step.activities?.medium ?? step.activity;

/**
 * Words and seconds for one step: what it shows by default (the step without its folded introduction or its other
 * activity variants), its Medium activity, and that activity's own evidence, open under its question, the first time
 * each source appears on the path (`seen`): a passage read once is skimmed after.
 */
function stepCost(step: EstimatedStep, sources: SourceLookup, seen: Set<string>): { words: number; seconds: number } {
  const activity = mediumActivity(step);
  const shown = Object.fromEntries(Object.entries(step).filter(([key]) => key !== "activities" && key !== "activity" && key !== "intro"));
  let words = countAll(shown) + countAll(activity ?? {});
  for (const id of new Set([...(activity?.sourceIds ?? []), ...(activity?.passages ?? [])])) {
    if (seen.has(id)) continue;
    seen.add(id);
    words += verseWords(lookup(sources, id));
  }
  return { words, seconds: activity ? ACTIVITY_SECONDS[activity.type] : 0 };
}

/**
 * A quick and a deep investigation. Counted: the start screen's question, hook and intro; each step's activity and
 * insight with the evidence open under it; and the big idea on the end screen. Not counted, because a learner opens
 * it only if they want it: common questions and "the question beneath this one" below Begin, each step's
 * introduction and other sources (folded below the activity), hints and explanations, and the full write-up behind
 * "See everything you found".
 */
export function estimateInvestigation(investigation: EstimatedInvestigation): InvestigationEstimate {
  const sources = new Map(investigation.sources.map((source) => [source.id, source]));
  const opening = countAll([investigation.question, investigation.hook, investigation.intro, investigation.discovery.keyIdeas[0] ?? ""]);
  const walk = (steps: readonly EstimatedStep[], seen: Set<string>) =>
    steps.reduce(
      (total, step) => {
        const cost = stepCost(step, sources, seen);
        return { words: total.words + cost.words, seconds: total.seconds + cost.seconds };
      },
      { words: 0, seconds: 0 },
    );
  const quick = walk(
    investigation.steps.filter((step) => (step.depth ?? "core") === "core"),
    new Set(),
  );
  const deepSeen = new Set<string>();
  const deep = walk(investigation.steps, deepSeen);
  for (const branch of investigation.branches ?? []) {
    deep.words += countAll([branch.question, branch.intro, branch.returnNote ?? ""]);
    const side = walk(branch.steps, deepSeen);
    deep.words += side.words;
    deep.seconds += side.seconds;
  }
  const minutes = (cost: { words: number; seconds: number }) => (opening + cost.words) / STUDY_READING_WPM + cost.seconds / 60;
  return { quick: minutes(quick), deep: minutes(deep), quickWords: opening + quick.words, deepWords: opening + deep.words };
}

/** The minutes shown on an investigation ("Quick · about 15 min"), rounded; a deep study is always the longer. */
export function investigationMinutes(investigation: EstimatedInvestigation): { quick: number; deep: number } {
  const estimate = estimateInvestigation(investigation);
  const round = (value: number) => Math.max(STUDY_MINUTES_ROUNDING, Math.round(value / STUDY_MINUTES_ROUNDING) * STUDY_MINUTES_ROUNDING);
  const quick = round(estimate.quick);
  return { quick, deep: Math.max(round(estimate.deep), quick + STUDY_MINUTES_ROUNDING) };
}

// --- Connect with Christ ----------------------------------------------------------------

export type EstimatedConnectSession = Pick<
  ConnectSession,
  "sourceId" | "intro" | "question" | "notice" | "insights" | "phrases" | "witness" | "ponder" | "prayer"
>;

/**
 * A Connect moment, read the way it asks to be read. Counted: the setting, the question (Understand Christ), the
 * passage, the details that open from its phrases (the moment asks for each to be tapped), the phrase to stay with
 * and its question, the question to ponder, the pause, and the prayer. What waits under "Go deeper" isn't counted.
 */
export function estimateConnectMoment(session: EstimatedConnectSession, sources: SourceLookup): { minutes: number; words: number } {
  const moment = connectMoment(session);
  const texts = [
    session.intro,
    session.question ?? "",
    ...moment.noticesAt.map((notice) => notice.text),
    moment.reflection ? `${moment.reflection.phrase} ${moment.reflection.prompt}` : "",
    moment.question ?? "",
    session.prayer ?? "",
  ];
  const words = texts.reduce((sum, text) => sum + wordCount(text), 0) + verseWords(lookup(sources, session.sourceId));
  const seconds =
    (words / CONNECT_READING_WPM) * 60 +
    (moment.reflection !== undefined ? CONNECT_SECONDS.reflection : 0) +
    (moment.question !== undefined ? CONNECT_SECONDS.question : 0) +
    CONNECT_SECONDS.pause +
    (session.prayer !== undefined ? CONNECT_SECONDS.prayer : 0);
  return { minutes: seconds / 60, words };
}
