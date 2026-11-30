import type { SectionId } from "@/domain/investigation";

/** A new draft; with a question id it is seeded from the question bank. */
export function newInvestigationHref(questionId?: string): string {
  return questionId ? `/investigations/new?question=${encodeURIComponent(questionId)}` : "/investigations/new";
}

/**
 * A saved investigation, optionally opened at a specific section. The id is a
 * query parameter so that one static page serves every investigation, which
 * lets the app open any investigation offline.
 */
export function investigationHref(id: string, section?: SectionId): string {
  const params = new URLSearchParams({ id });
  if (section) params.set("section", section);
  return `/investigations/view?${params}`;
}

/**
 * Where My research lived (retired in 4.2). The pages still open, with a short notice and, if the device has
 * saved research, a way to export it.
 */
export const retiredResearchHref = () => "/library";

// --- Gospel Labs 2.0 ---------------------------------------------------------

/** Personal Study's start page (4.2): pick a passage or a topic, read, highlight, and save. */
export const personalStudyHref = () => "/study/personal";

/** The guided investigation library. */
export const investigateHref = () => "/investigate";

/** A guided investigation (one static page per investigation; progress loads in the browser). */
export const studyInvestigationHref = (id: string) => `/investigate/${encodeURIComponent(id)}`;

/** An investigation in progress, opened straight at the learner's step instead of its overview. */
export const resumeInvestigationHref = (id: string) => `${studyInvestigationHref(id)}?resume`;

export const explorerHref = (passageId?: string) => (passageId ? `/explore/${encodeURIComponent(passageId)}` : "/explore");

export const characterHref = (attributeId?: string) => (attributeId ? `/character/${encodeURIComponent(attributeId)}` : "/character");

/** Connect with Christ, optionally opened at one session. */
export const connectHref = (sessionId?: string) => (sessionId ? `/connect?session=${encodeURIComponent(sessionId)}` : "/connect");

/**
 * The daily puzzle: today's, or a past one (by date or puzzle id) played as practice. One static page
 * serves them all, so every puzzle works offline.
 */
export function dailyHref(options: { date?: string; puzzle?: string } = {}): string {
  if (options.date) return `/daily?date=${encodeURIComponent(options.date)}`;
  if (options.puzzle) return `/daily?puzzle=${encodeURIComponent(options.puzzle)}`;
  return "/daily";
}

/** Past daily puzzles and results. */
export const dailyHistoryHref = () => "/daily/history";

/** The Discovery Notebook, optionally opened at one card (cards are personal data, so the id is a query parameter). */
export function notebookHref(cardId?: string): string {
  return cardId ? `/notebook?card=${encodeURIComponent(cardId)}` : "/notebook";
}

/** The Journal tab of the Notebook. */
export const journalHref = () => "/notebook?view=journal";

/** The Discovery Map, optionally focused on one node ("kind:id"). */
export function mapHref(nodeRef?: string): string {
  return nodeRef ? `/map?node=${encodeURIComponent(nodeRef)}` : "/map";
}
