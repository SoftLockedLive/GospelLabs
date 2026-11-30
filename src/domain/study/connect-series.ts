/**
 * Seasonal Connect with Christ series (4.5): a few moments meant to be read
 * in order, offered first during their season. The Christmas series runs from
 * December 1 to January 6 on the learner's own calendar.
 *
 * A series names its sessions by id, so anything that only knows a session's
 * id and format (Home's card, for one) offers the same moment /connect opens.
 * Its sessions stay in their own format's rotation all year; in season they
 * are simply offered first. Nothing here counts how far along the learner is.
 */
import type { ConnectSession } from "./content-schema";

export const CONNECT_SERIES_IDS = ["christmas"] as const;
export type ConnectSeriesId = (typeof CONNECT_SERIES_IDS)[number];

/** A calendar day without a year. */
export interface MonthDay {
  /** 1–12. */
  month: number;
  day: number;
}

export interface ConnectSeries {
  id: ConnectSeriesId;
  /** Its name in the format picker. */
  label: string;
  /** One line under the picker, like a format's description. */
  description: string;
  /** First and last day of its season, inclusive, on the learner's own calendar. May run past New Year. */
  season: { from: MonthDay; to: MonthDay };
  /** Its moments, in the order they're read. */
  sessionIds: readonly string[];
}

export const CHRISTMAS_SERIES: ConnectSeries = {
  id: "christmas",
  label: "Christmas",
  description: "His birth, from the prophecies to the wise men.",
  season: { from: { month: 12, day: 1 }, to: { month: 1, day: 6 } },
  sessionIds: [
    "unto-us-a-child-is-born",
    "he-loveth-his-children",
    "a-sign-at-his-coming",
    "on-the-morrow-come-i",
    "good-tidings",
    "let-us-now-go",
    "worshipped-him",
  ],
};

export const CONNECT_SERIES: readonly ConnectSeries[] = [CHRISTMAS_SERIES];

const dayOfYear = ({ month, day }: MonthDay) => month * 100 + day;

/** True if `date`, on this device's calendar, falls in the series' season. */
export function inSeason(series: Pick<ConnectSeries, "season">, date: Date): boolean {
  const today = dayOfYear({ month: date.getMonth() + 1, day: date.getDate() });
  const from = dayOfYear(series.season.from);
  const to = dayOfYear(series.season.to);
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
}

/** The series in season on `date` that has at least one of `sessions`, if any. */
export function seriesInSeason(
  date: Date,
  sessions: readonly Pick<ConnectSession, "id">[],
  series: readonly ConnectSeries[] = CONNECT_SERIES,
): ConnectSeries | undefined {
  const ids = new Set(sessions.map((session) => session.id));
  return series.find((item) => inSeason(item, date) && item.sessionIds.some((id) => ids.has(id)));
}

/** The series' sessions that exist, in its order. */
export function seriesSessions<T extends Pick<ConnectSession, "id">>(sessions: readonly T[], series: Pick<ConnectSeries, "sessionIds">): T[] {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  return series.sessionIds.flatMap((id) => {
    const session = byId.get(id);
    return session ? [session] : [];
  });
}

export function findSeries(id: string | null | undefined, series: readonly ConnectSeries[] = CONNECT_SERIES): ConnectSeries | undefined {
  return series.find((item) => item.id === id);
}
