/**
 * One sync: fetch what changed on the server, reconcile it with this device
 * record by record (merge.ts), write the server's winners here, and send this
 * device's winners up. Storage-agnostic about the server (a Remote), so tests
 * run it against an in-memory one.
 *
 * - Local reads, the server's winners, and the shadow are written in one
 *   IndexedDB transaction, so a sync never half-applies.
 * - A record edited here while its upload is in flight is sent again next
 *   time: the shadow keeps the hash of what was sent, not of what's stored.
 * - A write the server refuses as stale (409: another device saved a newer
 *   one meanwhile) comes back with the server's copy and is reconciled again,
 *   up to MAX_ROUNDS times.
 */
import type { GospelLabsDatabase } from "@/persistence/db";
import { contentHash, decide, recordTime, type RemoteDoc, type ShadowEntry } from "./merge";
import { STORE_ADAPTERS, type StoreAdapter } from "./stores";

export interface PushItem {
  store: string;
  key: string;
  data: unknown;
  deleted: boolean;
  clientUpdatedAt: number;
  /** The server's id, when it already has the record. */
  docId?: string;
}

/**
 * A sent item: saved (the server's copy back), or refused, with the server's current copy when it
 * has one (a stale write), or none (a record it won't take, which stays here unsent).
 */
export type PushResult = { ok: true; doc: RemoteDoc } | { ok: false; current: RemoteDoc | null };

export interface Remote {
  /** Every record changed at or after `since` (the server's `updated`), or all of them; oldest first. */
  pull(since: string | null): Promise<RemoteDoc[]>;
  /** Sends changes; one result per item, in order. Throws if the server can't be reached. */
  push(items: PushItem[]): Promise<PushResult[]>;
}

export interface SyncResult {
  cursor: string | null;
  /** Records written here. */
  pulled: number;
  /** Records sent. */
  pushed: number;
}

const MAX_ROUNDS = 3;

/** How far before the cursor each pull starts again (see pullSince). */
export const PULL_OVERLAP_MS = 60_000;

/**
 * Where a pull starts: a minute before the newest server time this device has. A write the server
 * stamped earlier but committed later (another device's, mid-transaction) would otherwise fall behind
 * the cursor and never arrive. Pulling a record again is harmless: it matches the shadow, so nothing
 * is written or sent. The cursor is the server's `updated` ("2026-11-30 10:00:00.123Z").
 */
export function pullSince(cursor: string | null): string | null {
  if (!cursor) return null;
  const time = Date.parse(cursor.replace(" ", "T"));
  if (Number.isNaN(time)) return cursor;
  return new Date(time - PULL_OVERLAP_MS).toISOString().replace("T", " ");
}
const shadowId = (store: string, key: string) => `${store}/${key}`;

interface StorePlan {
  adapter: StoreAdapter;
  pushes: PushItem[];
  hashes: Map<string, string>;
  pulled: number;
}

/** Reconciles one store and writes the server's winners here. Must run inside a transaction for table stores. */
async function reconcile(
  db: GospelLabsDatabase,
  adapter: StoreAdapter,
  remotes: Map<string, RemoteDoc>,
  now: number,
): Promise<StorePlan> {
  const local = await adapter.readAll(db);
  const shadows = new Map(
    (await db.syncShadow.where("id").startsWith(`${adapter.store}/`).toArray()).map((entry) => [entry.key, entry]),
  );
  const keys = new Set([...local.keys(), ...remotes.keys(), ...shadows.keys()]);
  const puts: unknown[] = [];
  const deletes: string[] = [];
  const shadowWrites: ShadowEntry[] = [];
  const plan: StorePlan = { adapter, pushes: [], hashes: new Map(), pulled: 0 };

  for (const key of keys) {
    const record = local.get(key);
    const shadow = shadows.get(key);
    let remote = remotes.get(key);
    let accepted: unknown = null;
    if (remote && !remote.deleted) {
      accepted = adapter.accept(remote.data, key);
      // A copy this version can't use is left alone on both sides.
      if (accepted === null) remote = undefined;
    }
    const decision = decide({
      local: record,
      shadow,
      remote,
      rule: adapter.rule,
      preferRemoteOnFirstSync: adapter.preferRemoteOnFirstSync,
      localTime: adapter.timed ? recordTime(record, now) : now,
      now,
    });
    const docId = remote?.id ?? shadow?.docId;
    const remember = (doc: RemoteDoc, hash: string) =>
      shadowWrites.push({ id: shadowId(adapter.store, key), store: adapter.store, key, hash, rev: doc.clientUpdatedAt, deleted: doc.deleted, docId: doc.id });

    if (decision.kind === "adopt" && remote) {
      remember(remote, remote.deleted ? "" : contentHash(accepted));
    } else if (decision.kind === "pull" && remote) {
      if (remote.deleted) {
        if (record !== undefined) deletes.push(key);
      } else {
        puts.push(accepted);
      }
      plan.pulled++;
      remember(remote, remote.deleted ? "" : contentHash(accepted));
    } else if (decision.kind === "push") {
      const deleted = record === undefined;
      plan.pushes.push({ store: adapter.store, key, data: deleted ? null : record, deleted, clientUpdatedAt: decision.rev, docId });
      plan.hashes.set(key, deleted ? "" : contentHash(record));
    }
  }
  await adapter.write(db, puts, deletes);
  if (shadowWrites.length) await db.syncShadow.bulkPut(shadowWrites);
  return plan;
}

function latest(cursor: string | null, docs: readonly RemoteDoc[]): string | null {
  let newest = cursor;
  for (const doc of docs) if (newest === null || doc.updated > newest) newest = doc.updated;
  return newest;
}

export async function runSync(
  db: GospelLabsDatabase,
  remote: Remote,
  { cursor, now = Date.now, adapters = STORE_ADAPTERS }: { cursor: string | null; now?: () => number; adapters?: readonly StoreAdapter[] },
): Promise<SyncResult> {
  const result: SyncResult = { cursor, pulled: 0, pushed: 0 };
  // Server copies handed back with a refused write, reconciled in the next round.
  let refused: RemoteDoc[] = [];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const pulled = await remote.pull(result.cursor);
    const byStore = new Map<string, Map<string, RemoteDoc>>();
    // Oldest first, so a record reported twice ends with its newest copy.
    for (const doc of [...pulled, ...refused]) {
      if (!byStore.has(doc.store)) byStore.set(doc.store, new Map());
      byStore.get(doc.store)!.set(doc.key, doc);
    }
    const remotesFor = (adapter: StoreAdapter) => byStore.get(adapter.store) ?? new Map<string, RemoteDoc>();

    const tableAdapters = adapters.filter((adapter) => adapter.table);
    const otherAdapters = adapters.filter((adapter) => !adapter.table);
    const plans: StorePlan[] = await db.transaction(
      "rw",
      [...tableAdapters.map((adapter) => adapter.table!(db)), db.syncShadow],
      async () => {
        const done: StorePlan[] = [];
        for (const adapter of tableAdapters) done.push(await reconcile(db, adapter, remotesFor(adapter), now()));
        return done;
      },
    );
    for (const adapter of otherAdapters) plans.push(await reconcile(db, adapter, remotesFor(adapter), now()));
    for (const plan of plans) result.pulled += plan.pulled;
    // Only after this device holds everything up to it: the next sync asks for what came after.
    result.cursor = latest(result.cursor, pulled);

    const items = plans.flatMap((plan) => plan.pushes);
    if (items.length === 0) return result;
    const outcomes = await remote.push(items);
    const hashFor = (item: PushItem) => plans.find((plan) => plan.adapter.store === item.store)!.hashes.get(item.key) ?? "";
    const saved: ShadowEntry[] = [];
    refused = [];
    outcomes.forEach((outcome, index) => {
      const item = items[index];
      if (outcome.ok) {
        const { doc } = outcome;
        saved.push({ id: shadowId(item.store, item.key), store: item.store, key: item.key, hash: hashFor(item), rev: doc.clientUpdatedAt, deleted: doc.deleted, docId: doc.id });
        result.pushed++;
      } else if (outcome.current) {
        refused.push(outcome.current);
      }
    });
    if (saved.length) await db.syncShadow.bulkPut(saved);
    if (refused.length === 0) return result;
  }
  return result;
}

/** Forget what this device agreed with the server (sign-out, or another account signing in). */
export async function clearShadow(db: GospelLabsDatabase): Promise<void> {
  await db.syncShadow.clear();
}
