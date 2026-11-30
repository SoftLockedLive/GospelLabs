import { describe, expect, it } from "vitest";
import { contentHash, decide, type DecideInput, type RemoteDoc, type ShadowEntry } from "./merge";

const T = (minute: number) => Date.UTC(2026, 10, 30, 12, minute);
const entry = (text: string, minute: number) => ({ id: "e1", text, updatedAt: new Date(T(minute)).toISOString() });
const remote = (data: unknown, rev: number, deleted = false): RemoteDoc => ({
  id: "doc1", store: "journal", key: "e1", data: deleted ? null : data, clientUpdatedAt: rev, deleted, updated: "2026-11-30 12:00:00.000Z",
});
const shadowOf = (data: unknown, rev: number, deleted = false): ShadowEntry => ({
  id: "journal/e1", store: "journal", key: "e1", hash: deleted ? "" : contentHash(data), rev, deleted, docId: "doc1",
});
const run = (input: Partial<DecideInput>) =>
  decide({ local: undefined, shadow: undefined, remote: undefined, rule: "newest", localTime: T(30), now: T(59), ...input });

describe("contentHash", () => {
  it("ignores key order and tells different content apart", () => {
    expect(contentHash({ a: 1, b: [1, 2] })).toBe(contentHash({ b: [1, 2], a: 1 }));
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
  });
});

describe("decide", () => {
  const v1 = entry("first", 1);
  const v2 = entry("second", 2);
  const v3 = entry("third", 3);

  it("does nothing when neither side changed", () => {
    expect(run({ local: v1, shadow: shadowOf(v1, T(1)), remote: remote(v1, T(1)), localTime: T(1) })).toEqual({ kind: "none" });
    expect(run({ local: v1, shadow: shadowOf(v1, T(1)), localTime: T(1) })).toEqual({ kind: "none" });
  });

  it("sends a record made or edited here", () => {
    expect(run({ local: v1, localTime: T(1) })).toEqual({ kind: "push", rev: T(1) });
    expect(run({ local: v2, shadow: shadowOf(v1, T(1)), localTime: T(2) })).toEqual({ kind: "push", rev: T(2) });
  });

  it("always stamps a sent change later than the server's copy", () => {
    // This device's clock is behind: its edit at minute 2 must still replace minute 5.
    expect(run({ local: v2, shadow: shadowOf(v1, T(5)), localTime: T(2) })).toEqual({ kind: "push", rev: T(5) + 1 });
  });

  it("sends a delete made here as a tombstone, stamped now", () => {
    expect(run({ shadow: shadowOf(v1, T(1)), now: T(40) })).toEqual({ kind: "push", rev: T(40) });
  });

  it("takes the server's change when this device didn't change the record", () => {
    expect(run({ local: v1, shadow: shadowOf(v1, T(1)), remote: remote(v2, T(2)), localTime: T(1) })).toEqual({ kind: "pull" });
    expect(run({ local: v1, shadow: shadowOf(v1, T(1)), remote: remote(null, T(2), true), localTime: T(1) })).toEqual({ kind: "pull" });
    expect(run({ remote: remote(v1, T(1)) })).toEqual({ kind: "pull" });
  });

  it("just remembers the server's copy when both sides already agree", () => {
    expect(run({ local: v1, remote: remote(v1, T(1)), localTime: T(1) })).toEqual({ kind: "adopt" });
    expect(run({ shadow: shadowOf(v1, T(1)), remote: remote(null, T(2), true) })).toEqual({ kind: "adopt" });
  });

  describe("when both sides changed", () => {
    it("keeps the newer edit", () => {
      expect(run({ local: v3, shadow: shadowOf(v1, T(1)), remote: remote(v2, T(2)), localTime: T(3) })).toEqual({ kind: "push", rev: T(3) });
      expect(run({ local: v2, shadow: shadowOf(v1, T(1)), remote: remote(v3, T(3)), localTime: T(2) })).toEqual({ kind: "pull" });
    });

    it("keeps the server's copy on a tie, so every device agrees", () => {
      expect(run({ local: v2, shadow: shadowOf(v1, T(1)), remote: remote(entry("other", 2), T(2)), localTime: T(2) })).toEqual({ kind: "pull" });
    });

    it("brings back a record deleted here but edited elsewhere", () => {
      expect(run({ shadow: shadowOf(v1, T(1)), remote: remote(v2, T(2)) })).toEqual({ kind: "pull" });
    });

    it("lets a later delete elsewhere win over an earlier edit here, and an edit after it win over the delete", () => {
      expect(run({ local: v2, shadow: shadowOf(v1, T(1)), remote: remote(null, T(3), true), localTime: T(2) })).toEqual({ kind: "pull" });
      expect(run({ local: v3, shadow: shadowOf(v1, T(1)), remote: remote(null, T(2), true), localTime: T(3) })).toEqual({ kind: "push", rev: T(3) });
    });

    it("keeps the daily result completed first", () => {
      const result = (completed: number) => ({ id: "2026-11-30", completedAt: new Date(T(completed)).toISOString(), updatedAt: new Date(T(completed)).toISOString() });
      const daily = (local: unknown, server: unknown, localTime: number) =>
        run({ rule: "first", local, remote: { ...remote(server, T(50)), key: "2026-11-30" }, localTime });
      expect(daily(result(10), result(20), T(10))).toEqual({ kind: "push", rev: T(50) + 1 });
      expect(daily(result(20), result(10), T(20))).toEqual({ kind: "pull" });
    });
  });

  describe("on a device's first sync (no shadow)", () => {
    it("never drops a record here because the server deleted it", () => {
      expect(run({ local: v1, remote: remote(null, T(9), true), localTime: T(1) })).toEqual({ kind: "push", rev: T(9) + 1 });
    });

    it("merges by time: the newer copy of a record on both sides wins", () => {
      expect(run({ local: v2, remote: remote(v1, T(1)), localTime: T(2) })).toEqual({ kind: "push", rev: T(2) });
      expect(run({ local: v1, remote: remote(v2, T(2)), localTime: T(1) })).toEqual({ kind: "pull" });
    });

    it("takes the account's settings rather than this device's", () => {
      expect(run({ local: { difficulty: "hard" }, remote: remote({ difficulty: "easy" }, T(1)), preferRemoteOnFirstSync: true, localTime: T(59) })).toEqual({ kind: "pull" });
    });
  });
});
