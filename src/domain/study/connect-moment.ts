/**
 * A Connect with Christ moment: the short, about-five-minute shape of a
 * session. A moment shows the session's painting and title, its setting, its
 * one passage (in See Christ, with details that open from their phrases), one
 * phrase to stay with (the short reflection) and one question to ponder.
 * Everything else the session has (what the sources show, more details, more
 * phrases, another witness, more questions, other sources) waits, folded,
 * under "Go deeper".
 *
 * Type-only imports, so the time estimates (time-estimates.ts) can use this
 * from inside the content schema without an import cycle.
 */
import type { ConnectNotice, ConnectNoticeAt, ConnectPhrase, ConnectSession } from "./content-schema";

export type ConnectMomentSource = Pick<ConnectSession, "notice" | "insights" | "phrases" | "witness" | "ponder">;

export interface ConnectMoment {
  /** The phrase to stay with, and its question: the moment's short reflection. */
  reflection?: ConnectPhrase;
  /** The one question to ponder. */
  question?: string;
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
  const [reflection, ...phrases] = session.phrases;
  const [question, ...questions] = session.ponder;
  return {
    reflection,
    question,
    noticesAt: session.notice.filter(isAt),
    deeper: {
      notices: session.notice.filter((notice): notice is string => !isAt(notice)),
      insights: session.insights,
      phrases,
      witness: session.witness,
      questions,
    },
  };
}

/** True if a moment has anything under "Go deeper". */
export function hasDeeper(moment: ConnectMoment): boolean {
  const { notices, insights, phrases, witness, questions } = moment.deeper;
  return notices.length + insights.length + phrases.length + questions.length > 0 || !!witness;
}
