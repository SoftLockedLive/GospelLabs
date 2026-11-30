import { afterEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/persistence/test-utils";
import type { GospelLabsDatabase } from "@/persistence/db";
import { pullSince, runSync, type PushItem, type PushResult, type Remote } from "./engine";
import type { RemoteDoc } from "./merge";
import { PREFERENCES_KEY, STORE_ADAPTERS } from "./stores";

// Settings live in localStorage, which these tests don't have; every IndexedDB store is covered.
const adapters = STORE_ADAPTERS.filter((adapter) => adapter.table);

/** The account server in memory, with its stale-write rule (409) and unique (store, key). */
class FakeServer {
  docs: RemoteDoc[] = [];
  private clock = 0;
  private ids = 0;
  /** Runs before each push is applied, to let "another device" write in between. */
  beforePush?: () => void;

  write(item: PushItem): PushResult {
    const existing = this.docs.find((doc) => doc.store === item.store && doc.key === item.key);
    if (existing && (!item.docId || item.clientUpdatedAt < existing.clientUpdatedAt)) return { ok: false, current: { ...existing } };
    const updated = String(++this.clock).padStart(6, "0");
    const doc: RemoteDoc = { id: existing?.id ?? `d${++this.ids}`, store: item.store, key: item.key, data: item.data, clientUpdatedAt: item.clientUpdatedAt, deleted: item.deleted, updated };
    this.docs = [...this.docs.filter((other) => other !== existing), doc];
    return { ok: true, doc: { ...doc } };
  }

  remote(): Remote {
    return {
      pull: async (since) =>
        structuredClone(this.docs.filter((doc) => since === null || doc.updated >= since).sort((a, b) => a.updated.localeCompare(b.updated))),
      push: async (items) => {
        const hook = this.beforePush;
        this.beforePush = undefined;
        hook?.();
        return items.map((item) => this.write(structuredClone(item)));
      },
    };
  }
}

class Device {
  db: GospelLabsDatabase = createTestDatabase();
  cursor: string | null = null;
  constructor(private server: FakeServer, private clock = { now: Date.UTC(2026, 10, 30, 13) }) {}
  async sync() {
    const result = await runSync(this.db, this.server.remote(), { cursor: this.cursor, adapters, now: () => this.clock.now });
    this.cursor = result.cursor;
    return result;
  }
  texts = async () => (await this.db.journal.toArray()).map((entry) => entry.text).sort();
}

const at = (minute: number) => new Date(Date.UTC(2026, 10, 30, 12, minute)).toISOString();
const journal = (id: string, text: string, minute = 0) => ({ id, createdAt: at(0), updatedAt: at(minute), kind: "thought" as const, text });
const daily = (date: string, minute: number) => ({
  id: date, date, puzzleId: `p-${date}`, type: "who-am-i", startedAt: at(0), completedAt: at(minute), updatedAt: at(minute), outcome: "solved" as const,
});

describe("runSync", () => {
  it("copies one device's data to another", async () => {
    const server = new FakeServer();
    const a = new Device(server);
    await a.db.journal.bulkPut([journal("j1", "Faith"), journal("j2", "Hope")]);
    await a.db.dailyResults.put(daily("2026-11-29", 5));
    expect((await a.sync()).pushed).toBe(3);

    const b = new Device(server);
    expect((await b.sync()).pulled).toBe(3);
    expect(await b.texts()).toEqual(["Faith", "Hope"]);
    expect(await b.db.dailyResults.get("2026-11-29")).toEqual(daily("2026-11-29", 5));
    // Nothing left to do on either side.
    expect(await a.sync()).toMatchObject({ pulled: 0, pushed: 0 });
    expect(await b.sync()).toMatchObject({ pulled: 0, pushed: 0 });
  });

  it("sends deletes to other devices, and keeps a tombstone on the server", async () => {
    const server = new FakeServer();
    const a = new Device(server);
    const b = new Device(server);
    await a.db.journal.bulkPut([journal("j1", "Faith"), journal("j2", "Hope")]);
    await a.sync();
    await b.sync();
    await a.db.journal.delete("j1");
    await a.sync();
    await b.sync();
    expect(await b.texts()).toEqual(["Hope"]);
    expect(server.docs.find((doc) => doc.key === "j1")).toMatchObject({ deleted: true, data: null });
  });

  it("merges on a device's first sync, keeping its own records", async () => {
    const server = new FakeServer();
    const a = new Device(server);
    await a.db.journal.bulkPut([journal("j1", "From A"), journal("gone", "Deleted on A")]);
    await a.sync();
    await a.db.journal.delete("gone");
    await a.sync();

    const b = new Device(server);
    await b.db.journal.bulkPut([journal("j2", "From B"), journal("gone", "Still on B", 1)]);
    await b.sync();
    expect(await b.texts()).toEqual(["From A", "From B", "Still on B"]);
    await a.sync();
    expect(await a.texts()).toEqual(["From A", "From B", "Still on B"]);
  });

  it("keeps the newer of two edits to the same record", async () => {
    const server = new FakeServer();
    const a = new Device(server);
    const b = new Device(server);
    await a.db.journal.put(journal("j1", "v1", 1));
    await a.sync();
    await b.sync();
    await a.db.journal.put(journal("j1", "edited on A", 2));
    await b.db.journal.put(journal("j1", "edited on B", 3));
    await a.sync();
    await b.sync();
    await a.sync();
    expect(await a.texts()).toEqual(["edited on B"]);
    expect(await b.texts()).toEqual(["edited on B"]);
  });

  it("reconciles a write refused as stale because another device saved a newer one meanwhile", async () => {
    const server = new FakeServer();
    const a = new Device(server);
    await a.db.journal.put(journal("j1", "v1", 1));
    await a.sync();
    await a.db.journal.put(journal("j1", "older edit on A", 2));
    const docId = server.docs[0].id;
    server.beforePush = () => server.write({ store: "journal", key: "j1", data: journal("j1", "newer on B", 3), deleted: false, clientUpdatedAt: Date.parse(at(3)), docId });
    await a.sync();
    expect(await a.texts()).toEqual(["newer on B"]);
    expect(server.docs[0].data).toMatchObject({ text: "newer on B" });
  });

  it("keeps the daily result completed first", async () => {
    const server = new FakeServer();
    const a = new Device(server);
    const b = new Device(server);
    await a.db.dailyResults.put(daily("2026-11-30", 20));
    await a.sync();
    await b.db.dailyResults.put(daily("2026-11-30", 10));
    await b.sync();
    await a.sync();
    expect((await a.db.dailyResults.get("2026-11-30"))?.completedAt).toBe(at(10));
  });

  it("never syncs half-played puzzles, and ignores server data this version can't read", async () => {
    const server = new FakeServer();
    const a = new Device(server);
    await a.db.puzzleDrafts.put({ id: "daily:2026-11-30", updatedAt: at(1) } as never);
    await a.sync();
    expect(server.docs).toEqual([]);
    server.write({ store: "journal", key: "bad", data: { id: "bad", text: "" }, deleted: false, clientUpdatedAt: 5 });
    await a.sync();
    expect(await a.db.journal.count()).toBe(0);
  });

  it("pulling records again (the overlap before the cursor) writes and sends nothing", async () => {
    const server = new FakeServer();
    const a = new Device(server);
    await a.db.journal.bulkPut([journal("j1", "Faith"), journal("j2", "Hope", 1)]);
    await a.sync();
    const b = new Device(server);
    await b.sync();
    // Every pull hands back everything, as an overlap reaching past every record would.
    const everything = server.remote();
    const again: Remote = { pull: () => everything.pull(null), push: (items) => everything.push(items) };
    for (const device of [a, b]) {
      expect(await runSync(device.db, again, { cursor: device.cursor, adapters })).toMatchObject({ pulled: 0, pushed: 0 });
    }
    expect(await b.texts()).toEqual(["Faith", "Hope"]);
  });
});

describe("pullSince", () => {
  it("starts a minute before the cursor, in the server's format", () => {
    expect(pullSince(null)).toBeNull();
    expect(pullSince("2026-11-30 10:00:30.123Z")).toBe("2026-11-30 09:59:30.123Z");
    expect(pullSince("2026-12-01 00:00:10.000Z")).toBe("2026-11-30 23:59:10.000Z");
  });
});

describe("synced settings", () => {
  const settings = STORE_ADAPTERS.filter((adapter) => adapter.store === "preferences");
  const stored = new Map<string, string>();
  const useStorage = (preferences: object) => {
    stored.clear();
    stored.set("gospel-labs:preferences", JSON.stringify(preferences));
    const localStorage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) };
    Object.assign(globalThis, { window: { localStorage, dispatchEvent: () => true } });
  };
  const local = () => JSON.parse(stored.get("gospel-labs:preferences") ?? "{}");
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("ignores a value this version doesn't know: no reset here, nothing sent back", async () => {
    useStorage({ difficulty: "hard", displayName: "Al", motion: "off" });
    const server = new FakeServer();
    const newer = {
      displayName: "Sam",
      difficulty: "expert",
      hideStreak: true,
      activity: { offerBranches: false, showReflections: true, suggestDifficulty: true, futureOption: 1 },
    };
    server.write({ store: "preferences", key: PREFERENCES_KEY, data: newer, deleted: false, clientUpdatedAt: 5 });
    const db = new Device(server).db;
    const sync = (cursor: string | null) => runSync(db, server.remote(), { cursor, adapters: settings, now: () => Date.UTC(2026, 10, 30, 13) });

    const first = await sync(null);
    expect(first.pushed).toBe(0);
    // Known values arrive; the unknown difficulty leaves this device's own in place; device-only settings stay.
    expect(local()).toMatchObject({ displayName: "Sam", difficulty: "hard", hideStreak: true, motion: "off" });
    expect(local().activity).toMatchObject({ offerBranches: false });
    expect(await sync(first.cursor)).toMatchObject({ pulled: 0, pushed: 0 });
    expect(await sync(null)).toMatchObject({ pushed: 0 });
    expect(server.docs[0].data).toEqual(newer);
  });

  it("ignores a value of the wrong kind or out of range", async () => {
    useStorage({ displayName: "Al", hideStreak: false });
    const accepted = settings[0].accept({ displayName: "x".repeat(99), hideStreak: "yes", difficulty: "complex" }, PREFERENCES_KEY);
    expect(accepted).toMatchObject({ displayName: "Al", hideStreak: false, difficulty: "complex" });
    // A name the account doesn't have is cleared here, as before.
    expect(settings[0].accept({ difficulty: "easy" }, PREFERENCES_KEY)).not.toHaveProperty("displayName");
  });
});
