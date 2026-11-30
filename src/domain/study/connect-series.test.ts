/**
 * The Christmas series (4.5): offered first on Connect from December 1 to January 6 on the learner's own calendar,
 * read in order, and only then.
 */
import { describe, expect, it } from "vitest";
import { STUDY_CONTENT } from "@/lib/study-content";
import { formatForDay } from "./connect";
import {
  adjacentInLane,
  connectLaneLabel,
  laneForDay,
  sessionForLane,
  sessionForToday,
  sessionsInLane,
  type ConnectSessionRef,
} from "./connect-helpers";
import { CHRISTMAS_SERIES, inSeason, seriesInSeason, type ConnectSeries } from "./connect-series";

/** Local dates and times, so these pin the learner's own calendar whatever the test machine's time zone. */
const at = (year: number, month: number, date: number, hours = 12, minutes = 0) => new Date(year, month - 1, date, hours, minutes);

const SERIES: ConnectSeries = { ...CHRISTMAS_SERIES, sessionIds: ["xmas-1", "xmas-2", "xmas-3"] };
const SESSIONS: ConnectSessionRef[] = [
  { id: "see-a", format: "see" },
  { id: "xmas-2", format: "see" },
  { id: "understand-a", format: "understand" },
  { id: "xmas-1", format: "reflect" },
  { id: "reflect-a", format: "reflect" },
  { id: "xmas-3", format: "understand" },
];
const opened = (entries: Record<string, Date>) => new Map(Object.entries(entries).map(([id, date]) => [id, date.toISOString()]));

describe("the Christmas season", () => {
  it("runs from December 1 to January 6, inclusive, by local date", () => {
    expect(inSeason(CHRISTMAS_SERIES, at(2026, 11, 30, 23, 59))).toBe(false);
    expect(inSeason(CHRISTMAS_SERIES, at(2026, 12, 1, 0, 0))).toBe(true);
    expect(inSeason(CHRISTMAS_SERIES, at(2026, 12, 25))).toBe(true);
    expect(inSeason(CHRISTMAS_SERIES, at(2026, 12, 31, 23, 59))).toBe(true);
    expect(inSeason(CHRISTMAS_SERIES, at(2027, 1, 1, 0, 0))).toBe(true);
    expect(inSeason(CHRISTMAS_SERIES, at(2027, 1, 6, 23, 59))).toBe(true);
    expect(inSeason(CHRISTMAS_SERIES, at(2027, 1, 7, 0, 0))).toBe(false);
    expect(inSeason(CHRISTMAS_SERIES, at(2027, 7, 4))).toBe(false);
  });

  it("is only offered when its sessions exist", () => {
    expect(seriesInSeason(at(2026, 12, 10), SESSIONS, [SERIES])?.id).toBe("christmas");
    expect(seriesInSeason(at(2026, 12, 10), [{ id: "see-a" }], [SERIES])).toBeUndefined();
  });

  it("names the shipped series' moments, all ready to show", () => {
    const ids = new Set(STUDY_CONTENT.connectSessions.map((session) => session.id));
    expect(CHRISTMAS_SERIES.sessionIds.length).toBeGreaterThanOrEqual(5);
    expect(CHRISTMAS_SERIES.sessionIds.length).toBeLessThanOrEqual(7);
    for (const id of CHRISTMAS_SERIES.sessionIds) expect(ids.has(id), id).toBe(true);
  });
});

describe("Connect in the Christmas season", () => {
  const options = { series: [SERIES] };

  it("offers the series first, from its first moment, Dec 1–Jan 6 only", () => {
    expect(sessionForToday(SESSIONS, { date: at(2026, 12, 1, 0, 1), ...options })?.id).toBe("xmas-1");
    expect(sessionForToday(SESSIONS, { date: at(2027, 1, 6, 23, 0), ...options })?.id).toBe("xmas-1");
    expect(laneForDay(at(2026, 12, 1), SESSIONS, [SERIES])).toBe("christmas");
    for (const date of [at(2026, 11, 30, 23, 59), at(2027, 1, 7, 0, 1)]) {
      const today = sessionForToday(SESSIONS, { date, ...options });
      expect(today?.format, date.toString()).toBe(formatForDay(date));
      expect(laneForDay(date, SESSIONS, [SERIES])).toBe(formatForDay(date));
    }
  });

  it("goes through the series in order, keeps today's moment for the day, then goes round again", () => {
    const day1 = at(2026, 12, 1);
    const day2 = at(2026, 12, 2);
    expect(sessionForToday(SESSIONS, { date: day1, lastOpened: opened({ "xmas-1": day1 }), ...options })?.id).toBe("xmas-1");
    expect(sessionForToday(SESSIONS, { date: day2, lastOpened: opened({ "xmas-1": day1 }), ...options })?.id).toBe("xmas-2");
    // Opened out of order: the first not yet opened still comes next.
    expect(sessionForToday(SESSIONS, { date: day2, lastOpened: opened({ "xmas-3": day1 }), ...options })?.id).toBe("xmas-1");
    // All opened: the one opened longest ago.
    const all = opened({ "xmas-1": at(2026, 12, 3), "xmas-2": at(2026, 12, 4), "xmas-3": at(2026, 12, 5) });
    expect(sessionForToday(SESSIONS, { date: at(2026, 12, 6), lastOpened: all, ...options })?.id).toBe("xmas-1");
  });

  it("still offers a chosen format's own rotation in season", () => {
    expect(sessionForToday(SESSIONS, { date: at(2026, 12, 10), format: "understand", ...options })?.format).toBe("understand");
    expect(sessionForLane(SESSIONS, "reflect", { date: at(2026, 12, 10), ...options })?.format).toBe("reflect");
    expect(sessionForLane(SESSIONS, "christmas", { date: at(2026, 12, 10), ...options })?.id).toBe("xmas-1");
  });

  it("steps through the series in its order with Previous and Next, going round", () => {
    expect(sessionsInLane(SESSIONS, "christmas", [SERIES]).map((s) => s.id)).toEqual(["xmas-1", "xmas-2", "xmas-3"]);
    expect(adjacentInLane(SESSIONS, "christmas", { id: "xmas-1", format: "reflect" }, 1, [SERIES])?.id).toBe("xmas-2");
    expect(adjacentInLane(SESSIONS, "christmas", { id: "xmas-1", format: "reflect" }, -1, [SERIES])?.id).toBe("xmas-3");
    // In a format, the series' moments are just part of that format.
    expect(adjacentInLane(SESSIONS, "see", { id: "see-a", format: "see" }, 1, [SERIES])?.id).toBe("xmas-2");
  });

  it("names its choice “Christmas” beside the formats", () => {
    expect(connectLaneLabel("christmas")).toBe("Christmas");
    expect(connectLaneLabel("see")).toBe("See Christ");
  });
});
