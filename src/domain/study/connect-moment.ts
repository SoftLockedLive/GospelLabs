/**
 * A Connect with Christ moment: the about-five-minute shape of a session. A
 * moment shows the session's painting and title, its setting, its one passage
 * (in See Christ, with details that open from their phrases), the phrases to
 * stay with, another witness, and the questions to ponder. How many phrases
 * and questions, and whether the witness, is the session's `moment` (set so the
 * moment takes about five minutes; without it, one phrase and one question).
 * Everything else the session has (what the sources show, details not tied to
 * a phrase, the remaining phrases, witness and questions, other sources) waits,
 * folded, under "Go deeper".
 *
 * Type-only imports, so the time estimates (time-estimates.ts) can use this
 * from inside the content schema without an import cycle.
 */
import type { ConnectNotice, ConnectNoticeAt, ConnectPhrase, ConnectSession } from "./content-schema";

export type ConnectMomentSource = Pick<ConnectSession, "notice" | "insights" | "phrases" | "witness" | "ponder" | "moment">;

export interface ConnectMoment {
  /** The first phrase to stay with, and its question: the moment's reflection (the first of `reflections`). */
  reflection?: ConnectPhrase;
  /** Every phrase the moment shows, in order, each with its question. */
  reflections: ConnectPhrase[];
  /** The first question to ponder (the first of `questions`). */
  question?: string;
  /** Every question the moment shows. */
  questions: string[];
  /** Another witness, when the moment shows it rather than folding it under "Go deeper". */
  witness?: ConnectSession["witness"];
  /** Details that open from their phrases in the passage (See Christ). */
  noticesAt: ConnectNoticeAt[];
  /** What waits under "Go deeper". */
  deeper: {
    /** Details not tied to a phrase in the passage. */
    notices: string[];
    insights: ConnectSession["insights"];
    phrases: ConnectPhrase[];
    witness?: ConnectSession["witness"];
    questions: string[];
  };
}

const isAt = (notice: ConnectNotice): notice is ConnectNoticeAt => typeof notice !== "string";

export function connectMoment(session: ConnectMomentSource): ConnectMoment {
  const shown = { phrases: 1, questions: 1, witness: false, ...session.moment };
  const reflections = session.phrases.slice(0, shown.phrases);
  const questions = session.ponder.slice(0, shown.questions);
  return {
    reflection: reflections[0],
    reflections,
    question: questions[0],
    questions,
    witness: shown.witness ? session.witness : undefined,
    noticesAt: session.notice.filter(isAt),
    deeper: {
      notices: session.notice.filter((notice): notice is string => !isAt(notice)),
      insights: session.insights,
      phrases: session.phrases.slice(shown.phrases),
      witness: shown.witness ? undefined : session.witness,
      questions: session.ponder.slice(shown.questions),
    },
  };
}

/** True if a moment has anything under "Go deeper". */
export function hasDeeper(moment: ConnectMoment): boolean {
  const { notices, insights, phrases, witness, questions } = moment.deeper;
  return notices.length + insights.length + phrases.length + questions.length > 0 || !!witness;
}
