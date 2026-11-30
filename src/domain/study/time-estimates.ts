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

/**
 * Words a minute for Connect with Christ. Was 120 (read "slowly"), which the owner found far too slow after
 * timing their own moments (2026-11-30: "you think people read and ponder way to slow"). An engaged teen reads
 * plain prose silently at roughly 200–250 words a minute; a short passage of King James English on a phone, read
 * with attention rather than skimmed, sits at the low end of that, so 200.
 */
export const CONNECT_READING_WPM = 200;

/**
 * Seconds a Connect moment gives each part beyond reading it: the time an engaged teen actually stays, not the
 * time we'd hope for. Were 30/30/60/60, which assumed a long, still pause and a long prayer.
 */
export const CONNECT_SECONDS = {
  /** Staying with one phrase: read it again and think about its short question (was 30). */
  reflection: 20,
  /** Pondering a question: the moment's main thinking, so the longest (unchanged at 30). */
  question: 30,
  /** "Take a moment", the optional pause: about one slow breath of its breathing circle before most move on (was 60). */
  pause: 15,
  /** The optional invitation to pray: read it, and a short prayer for those who say one (was 60). */
  prayer: 30,
} as const;

/** Every Connect moment should take about five minutes: its estimate stays within this range (a content check). */
export const CONNECT_MINUTES_RANGE: readonly [number, number] = [4.5, 6];

/** Investigation labels are rounded to this many minutes ("about 15 min"). */
export const STUDY_MINUTES_ROUNDING = 5;

/** Every investigation should take about 15 minutes: its unrounded estimate stays within this range (a content check). */
export const STUDY_MINUTES_RANGE: readonly [number, number] = [12, 18];

// --- Counting -------------------------------------------------------------------

/** Words in a piece of text: letters and digits, with apostrophes inside words. */
export const wordCount = (text: string) => (text.match(/[\p{L}\p{N}’']+/gu) ?? []).length;

/**
 * Keys that hold ids, settings (a step's phase and method), answers, text shown only on request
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
  discovery: { keyIdeas: readonly string[] };
}

export interface InvestigationEstimate {
  /** Unrounded minutes for the path (every step; side questions are optional and not counted). */
  minutes: number;
  /** Words read by default. */
  words: number;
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
 * One walk through an investigation. Counted: the start screen's question, hook and intro; each step's activity and
 * insight with the evidence open under it; and the big idea on the end screen. Not counted, because a learner opens
 * it only if they want it: common questions and "the question beneath this one" below Begin, each step's
 * introduction and other sources (folded below the activity), hints and explanations, side questions, and the full
 * write-up behind "See everything you found".
 */
export function estimateInvestigation(investigation: EstimatedInvestigation): InvestigationEstimate {
  const sources = new Map(investigation.sources.map((source) => [source.id, source]));
  const opening = countAll([investigation.question, investigation.hook, investigation.intro, investigation.discovery.keyIdeas[0] ?? ""]);
  const seen = new Set<string>();
  const path = investigation.steps.reduce(
    (total, step) => {
      const cost = stepCost(step, sources, seen);
      return { words: total.words + cost.words, seconds: total.seconds + cost.seconds };
    },
    { words: 0, seconds: 0 },
  );
  const words = opening + path.words;
  return { minutes: words / STUDY_READING_WPM + path.seconds / 60, words };
}

/** The minutes shown on an investigation ("about 15 min"), rounded. */
export function investigationMinutes(investigation: EstimatedInvestigation): number {
  const { minutes } = estimateInvestigation(investigation);
  return Math.max(STUDY_MINUTES_ROUNDING, Math.round(minutes / STUDY_MINUTES_ROUNDING) * STUDY_MINUTES_ROUNDING);
}

// --- Case files (4.4) -------------------------------------------------------------------

/** A case file should take about 10–15 minutes: its unrounded estimate stays within this range (a content check). */
export const CASE_FILE_MINUTES_RANGE: readonly [number, number] = [9, 16];

/** The fields of a case file the estimate reads. */
export interface EstimatedCaseFile {
  question: string;
  hook: string;
  briefing: string;
  sources: readonly (VerseSource & { id: string })[];
  evidence: readonly { title: string; activity: EstimatedActivity }[];
  connect: EstimatedActivity;
  conclusion: EstimatedActivity;
  discovery: { keyIdeas: readonly string[] };
}

/**
 * One walk through a case file, counted like an investigation's path: the board's question, hook and briefing, each
 * passage once (open above its activity), each activity, then Put it together and the conclusion.
 */
export function estimateCaseFile(caseFile: EstimatedCaseFile): InvestigationEstimate {
  return estimateInvestigation({
    question: caseFile.question,
    hook: caseFile.hook,
    intro: caseFile.briefing,
    sources: caseFile.sources,
    steps: [
      ...caseFile.evidence.map((item) => ({ title: item.title, activity: item.activity })),
      { activity: caseFile.connect },
      { activity: caseFile.conclusion },
    ],
    discovery: caseFile.discovery,
  });
}

/** The minutes shown on a case file ("About 10 min"), rounded to five. */
export function caseFileMinutes(caseFile: EstimatedCaseFile): number {
  const { minutes } = estimateCaseFile(caseFile);
  return Math.max(STUDY_MINUTES_ROUNDING, Math.round(minutes / STUDY_MINUTES_ROUNDING) * STUDY_MINUTES_ROUNDING);
}

// --- Connect with Christ ----------------------------------------------------------------

export type EstimatedConnectSession = Pick<
  ConnectSession,
  "sourceId" | "intro" | "question" | "notice" | "insights" | "phrases" | "witness" | "ponder" | "prayer" | "moment"
>;

/**
 * A Connect moment, read the way it asks to be read. Counted: the setting, the question (Understand Christ), the
 * passage, the details that open from its phrases (the moment asks for each to be tapped), each phrase it shows with
 * its question, the witness when it's shown (its note and verses), each question to ponder, the pause, and the
 * prayer. What waits under "Go deeper" isn't counted.
 */
export function estimateConnectMoment(session: EstimatedConnectSession, sources: SourceLookup): { minutes: number; words: number } {
  const moment = connectMoment(session);
  const texts = [
    session.intro,
    session.question ?? "",
    ...moment.noticesAt.map((notice) => notice.text),
    ...moment.reflections.map((reflection) => `${reflection.phrase} ${reflection.prompt}`),
    moment.witness?.note ?? "",
    ...moment.questions,
    session.prayer ?? "",
  ];
  const words =
    texts.reduce((sum, text) => sum + wordCount(text), 0) +
    verseWords(lookup(sources, session.sourceId)) +
    (moment.witness ? verseWords(lookup(sources, moment.witness.sourceId)) : 0);
  const seconds =
    (words / CONNECT_READING_WPM) * 60 +
    moment.reflections.length * CONNECT_SECONDS.reflection +
    moment.questions.length * CONNECT_SECONDS.question +
    CONNECT_SECONDS.pause +
    (session.prayer !== undefined ? CONNECT_SECONDS.prayer : 0);
  return { minutes: seconds / 60, words };
}
