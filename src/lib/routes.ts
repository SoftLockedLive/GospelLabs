/**
 * Where My research lived (retired in 4.2). The pages still open, with a short notice and, if the device has
 * saved research, a way to export it.
 */
export const retiredResearchHref = () => "/library";

// --- Gospel Labs 2.0 ---------------------------------------------------------

/** Personal Study's start page (4.2): pick a passage or a topic, read, highlight, and save. */
export const personalStudyHref = () => "/study/personal";

/** The Study hub: every way to study. */
export const studyHref = () => "/study";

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
 * Today's path (4.8): after today's puzzle, a Connect moment (the one the puzzle is paired with, else today's), which
 * then ends the day back Home.
 */
export const todayMomentHref = (sessionId?: string) => (sessionId ? `${connectHref(sessionId)}&from=today` : "/connect?from=today");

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

// --- 4.4: Study modes ---------------------------------------------------------

/**
 * Study › Puzzles: puzzle packs and past daily puzzles. A pack, and a puzzle in it, open by query parameter on the
 * same static page (like the daily puzzle), so every puzzle works offline. A puzzle id is enough: ids are unique.
 */
export function puzzlesHref(options: { pack?: string; puzzle?: string; finished?: boolean } = {}): string {
  const params = new URLSearchParams();
  if (options.pack) params.set("pack", options.pack);
  if (options.puzzle) params.set("puzzle", options.puzzle);
  // A pack's finish screen (4.9), after its last puzzle.
  if (options.pack && options.finished) params.set("finished", "1");
  const query = params.toString();
  return query ? `/study/puzzles?${query}` : "/study/puzzles";
}

/** Study › Case files. */
export const caseFilesHref = () => "/study/cases";

/** One case file (one static page per case file; progress loads in the browser). */
export const caseFileHref = (id: string) => `/study/cases/${encodeURIComponent(id)}`;

// --- 4.5: Christmas ----------------------------------------------------------

/** The Advent calendar (one static page; which doors are open is decided in the browser, by date). */
export const christmasHref = () => "/christmas";
