/**
 * Helpers around the Connect with Christ rotation (connect.ts): when each
 * session was last opened, which session to show today, the previous and
 * next moments, and the Exploration record that remembers a session was opened.
 *
 * Only the fact that a session was opened is kept, so the rotation can offer
 * something fresh. Nothing here counts sessions, measures time spent, or
 * tracks streaks, and nothing is ever shown to the learner as a number.
 */
import { formatForDay, localDayIndex, pickConnectSession } from "./connect";
import { CONNECT_SERIES, findSeries, seriesInSeason, seriesSessions, type ConnectSeries, type ConnectSeriesId } from "./connect-series";
import { CONNECT_FORMAT_LABELS, CONNECT_FORMATS, type ConnectFormat, type ConnectSession } from "./content-schema";
import { explorationId, type Exploration } from "./user-data";

/** The fields the rotation reads. Lets callers pass lighter objects than whole sessions. */
export type ConnectSessionRef = Pick<ConnectSession, "id" | "format">;

/** pickConnectSession reads only `id` and `format`, so lighter session objects are safe to pass. */
function pick<T extends ConnectSessionRef>(sessions: readonly T[], options: Parameters<typeof pickConnectSession>[1]): T | undefined {
  return pickConnectSession(sessions as unknown as readonly ConnectSession[], options) as unknown as T | undefined;
}

/**
 * Session id → ISO time it was last opened, from the learner's Connect explorations. Records saved before
 * `lastOpenedAt` existed were stamped on every opening through updatedAt, so that stands in for it.
 */
export function lastOpenedBySession(
  explorations: readonly Pick<Exploration, "kind" | "contentId" | "updatedAt" | "lastOpenedAt">[],
): Map<string, string> {
  const lastOpened = new Map<string, string>();
  for (const record of explorations) {
    if (record.kind !== "connect") continue;
    const opened = record.lastOpenedAt ?? record.updatedAt;
    const current = lastOpened.get(record.contentId);
    if (!current || Date.parse(opened) > Date.parse(current)) lastOpened.set(record.contentId, opened);
  }
  return lastOpened;
}

/** The session opened most recently today among `sessions`, if any was. */
function openedToday<T extends ConnectSessionRef>(sessions: readonly T[], date: Date, lastOpened?: ReadonlyMap<string, string>): T | undefined {
  const today = localDayIndex(date);
  let latest: { session: T; at: number } | undefined;
  for (const session of sessions) {
    const opened = lastOpened?.get(session.id);
    const at = opened ? Date.parse(opened) : Number.NaN;
    if (Number.isNaN(at) || localDayIndex(new Date(at)) !== today) continue;
    if (!latest || at > latest.at) latest = { session, at };
  }
  return latest?.session;
}

/**
 * The session to show today. If a session in the format (or the series) was already opened today, it is shown
 * again, so leaving and coming back (or reloading) keeps the learner's place. Otherwise the rotation offers the
 * session opened least recently. With no format given, a series in season (connect-series.ts) comes first:
 * Dec 1–Jan 6 that's the Christmas series, read in its order.
 */
export function sessionForToday<T extends ConnectSessionRef>(
  sessions: readonly T[],
  options: { date: Date; format?: ConnectFormat; lastOpened?: ReadonlyMap<string, string>; series?: readonly ConnectSeries[] },
): T | undefined {
  if (!options.format) {
    const series = seriesInSeason(options.date, sessions, options.series);
    if (series) return seriesSessionForToday(sessions, series, options);
  }
  const format = options.format ?? formatForDay(options.date);
  const inFormat = sessions.filter((session) => session.format === format);
  return openedToday(inFormat, options.date, options.lastOpened) ?? pick(sessions, { date: options.date, format, lastOpened: options.lastOpened });
}

/**
 * A series' moment for today: the one opened today, if any; else the first never opened, in the series' order;
 * else the one opened least recently. So the moments are read in order, then go round again.
 */
export function seriesSessionForToday<T extends ConnectSessionRef>(
  sessions: readonly T[],
  series: Pick<ConnectSeries, "sessionIds">,
  options: { date: Date; lastOpened?: ReadonlyMap<string, string> },
): T | undefined {
  const inSeries = seriesSessions(sessions, series);
  const today = openedToday(inSeries, options.date, options.lastOpened);
  if (today) return today;
  const opened = (session: T) => options.lastOpened?.get(session.id);
  return inSeries.find((session) => !opened(session)) ?? [...inSeries].sort((a, b) => Date.parse(opened(a)!) - Date.parse(opened(b)!))[0];
}

/** Where a moment comes from on /connect: one of the three formats, or a seasonal series. */
export type ConnectLane = ConnectFormat | ConnectSeriesId;

export const isConnectFormat = (lane: string): lane is ConnectFormat => (CONNECT_FORMATS as readonly string[]).includes(lane);

/** A lane's name: "See Christ", or a series' label ("Christmas"). */
export function connectLaneLabel(lane: ConnectLane, series: readonly ConnectSeries[] = CONNECT_SERIES): string {
  return isConnectFormat(lane) ? CONNECT_FORMAT_LABELS[lane] : (findSeries(lane, series)?.label ?? lane);
}

/** Today's pick: the series in season (if it has sessions), else today's format. */
export function laneForDay(date: Date, sessions: readonly ConnectSessionRef[], series: readonly ConnectSeries[] = CONNECT_SERIES): ConnectLane {
  return seriesInSeason(date, sessions, series)?.id ?? formatForDay(date);
}

/** The sessions in a lane, in the order Previous and Next walk them. */
export function sessionsInLane<T extends ConnectSessionRef>(sessions: readonly T[], lane: ConnectLane, series: readonly ConnectSeries[] = CONNECT_SERIES): T[] {
  if (isConnectFormat(lane)) return sessions.filter((session) => session.format === lane);
  const found = findSeries(lane, series);
  return found ? seriesSessions(sessions, found) : [];
}

/** The session to show today in a lane. */
export function sessionForLane<T extends ConnectSessionRef>(
  sessions: readonly T[],
  lane: ConnectLane,
  options: { date: Date; lastOpened?: ReadonlyMap<string, string>; series?: readonly ConnectSeries[] },
): T | undefined {
  if (isConnectFormat(lane)) return sessionForToday(sessions, { ...options, format: lane });
  const found = findSeries(lane, options.series);
  return found ? seriesSessionForToday(sessions, found, options) : undefined;
}

/** Previous and Next within a lane, going round from the last to the first. */
export function adjacentInLane<T extends ConnectSessionRef>(
  sessions: readonly T[],
  lane: ConnectLane,
  current: ConnectSessionRef,
  step: 1 | -1,
  series: readonly ConnectSeries[] = CONNECT_SERIES,
): T | undefined {
  const inLane = sessionsInLane(sessions, lane, series);
  const index = inLane.findIndex((session) => session.id === current.id);
  if (index < 0 || inLane.length < 2) return undefined;
  return inLane[(index + step + inLane.length) % inLane.length];
}

/** True if the format has a session other than `current` to offer. */
export function hasAnotherSession(sessions: readonly ConnectSessionRef[], current: ConnectSessionRef): boolean {
  return sessions.some((session) => session.format === current.format && session.id !== current.id);
}

/**
 * Previous and Next: the moment before or after `current` in its format, in the order the sessions are written,
 * going round from the last to the first. Nothing counts how far along the learner is.
 */
export function adjacentSession<T extends ConnectSessionRef>(sessions: readonly T[], current: ConnectSessionRef, step: 1 | -1): T | undefined {
  const inFormat = sessions.filter((session) => session.format === current.format);
  const index = inFormat.findIndex((session) => session.id === current.id);
  if (index < 0 || inFormat.length < 2) return undefined;
  return inFormat[(index + step + inFormat.length) % inFormat.length];
}

/**
 * The Exploration recording that a session was opened at `now`. Keeps the
 * first-opened time and the private note of an existing record; records
 * nothing else about the session. Opening isn't an edit, so an existing
 * record's updatedAt stays as it was (see explorationSchema).
 */
export function openedExploration(existing: Exploration | undefined, sessionId: string, now: Date): Exploration {
  const at = now.toISOString();
  if (existing) return { ...existing, lastOpenedAt: at };
  return {
    id: explorationId("connect", sessionId),
    kind: "connect",
    contentId: sessionId,
    firstAt: at,
    updatedAt: at,
    lastOpenedAt: at,
    completedActivities: [],
    vocabulary: [],
    highlights: [],
    note: "",
  };
}

/**
 * The same record with the learner's private note: an edit, so updatedAt moves. (Writing in a session also
 * means it is open.) The note is never required and never evaluated.
 */
export function explorationWithNote(existing: Exploration | undefined, sessionId: string, note: string, now: Date): Exploration {
  return { ...openedExploration(existing, sessionId, now), note, updatedAt: now.toISOString() };
}
