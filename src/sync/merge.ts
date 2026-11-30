/**
 * How one synced record is reconciled between this device and the account
 * server. Pure: no storage, no network (see engine.ts for those).
 *
 * Every record is compared with the device's "shadow": the version of it this
 * device last agreed with the server (a hash of its content, the server's
 * `clientUpdatedAt`, and whether it was deleted). That tells which side changed
 * since then, so a change on only one side simply wins, and a delete is noticed
 * as a record that was in the shadow and is gone locally.
 *
 * When both sides changed (a conflict), the newer change wins, by the time the
 * learner made it (`updatedAt` in the record, `clientUpdatedAt` on the server),
 * except for daily puzzle results, which are history: the one completed first
 * wins, as when backups merge. A tie keeps the server's copy, so every device
 * settles on the same one.
 *
 * Nothing is lost silently:
 * - The first sync on a device (no shadow) merges: a record the server has
 *   deleted is kept and sent back up, and an edit always beats a delete it
 *   never saw.
 * - A record deleted here but changed on another device comes back.
 */
import { stableStringify } from "@/persistence/backup";

/** One record as the server has it ("docs" in the account server). */
export interface RemoteDoc {
  id: string;
  store: string;
  key: string;
  data: unknown;
  clientUpdatedAt: number;
  deleted: boolean;
  /** Server time of the last write: devices ask for everything since the newest one they've seen. */
  updated: string;
}

/** What this device last agreed with the server for one record. */
export interface ShadowEntry {
  /** `${store}/${key}` */
  id: string;
  store: string;
  key: string;
  /** contentHash() of the record, or "" for a delete. */
  hash: string;
  rev: number;
  deleted: boolean;
  /** The server's id for the record. */
  docId: string;
}

export type MergeRule = "newest" | "first";

export type Decision =
  /** Nothing to do. */
  | { kind: "none" }
  /** Both sides already agree: just remember the server's version. */
  | { kind: "adopt" }
  /** The server's copy wins: write it here (or delete it here). */
  | { kind: "pull" }
  /** This device's copy (or its delete) wins: send it, stamped `rev`. */
  | { kind: "push"; rev: number };

export interface DecideInput {
  /** The record stored on this device, if any. */
  local: unknown;
  shadow: ShadowEntry | undefined;
  /** The server's copy, when the server reported it (new or changed since the last sync). */
  remote: RemoteDoc | undefined;
  rule: MergeRule;
  /** Settings: on a device's first sync, take the account's copy rather than this device's. */
  preferRemoteOnFirstSync?: boolean;
  /** When this device's copy was last changed (ms); for records without their own time, now. */
  localTime: number;
  now: number;
}

/** A short fingerprint of a record's content, ignoring key order (cyrb53, a 53-bit hash, of its sorted JSON). */
export function contentHash(value: unknown): string {
  const text = stableStringify(value) ?? "";
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ":" + text.length.toString(36);
}

const parseTime = (value: unknown) => (typeof value === "string" ? Date.parse(value) : NaN);

/** When a record was last changed by the learner (ms), from its `updatedAt`; `fallback` when it has none. */
export function recordTime(record: unknown, fallback: number): number {
  const time = parseTime((record as { updatedAt?: unknown } | null)?.updatedAt);
  return Number.isNaN(time) ? fallback : time;
}

/** When a daily result was completed (ms); results without a readable time sort last. */
function completedTime(record: unknown): number {
  const raw = (record ?? {}) as { completedAt?: unknown; updatedAt?: unknown };
  const time = parseTime(raw.completedAt ?? raw.updatedAt);
  return Number.isNaN(time) ? Infinity : time;
}

export function decide({ local, shadow, remote, rule, preferRemoteOnFirstSync, localTime, now }: DecideInput): Decision {
  const hasLocal = local !== undefined;
  const localChanged = hasLocal ? !shadow || shadow.deleted || shadow.hash !== contentHash(local) : !!shadow && !shadow.deleted;
  const remoteChanged = !!remote && (!shadow || remote.clientUpdatedAt !== shadow.rev || remote.deleted !== shadow.deleted);
  // A change sent from here must be stamped later than anything the server has, or it's refused as stale.
  const floor = Math.max(shadow?.rev ?? 0, remote?.clientUpdatedAt ?? 0) + 1;
  const push = (time: number): Decision => ({ kind: "push", rev: Math.max(time, floor) });

  if (!remoteChanged) return localChanged ? push(hasLocal ? localTime : now) : { kind: "none" };

  const sameContent = hasLocal && !remote.deleted && contentHash(local) === contentHash(remote.data);
  const bothGone = !hasLocal && remote.deleted;
  if (sameContent || bothGone) return { kind: "adopt" };
  if (!localChanged) return { kind: "pull" };

  // Both sides changed since this device last synced.
  if (!hasLocal) return { kind: "pull" }; // deleted here, changed there: keep the change
  if (remote.deleted) {
    // First sync on this device: never let a delete it didn't see remove its data.
    if (!shadow) return push(localTime);
    return localTime > remote.clientUpdatedAt ? push(localTime) : { kind: "pull" };
  }
  if (!shadow && preferRemoteOnFirstSync) return { kind: "pull" };
  if (rule === "first") return completedTime(local) < completedTime(remote.data) ? push(localTime) : { kind: "pull" };
  return localTime > remote.clientUpdatedAt ? push(localTime) : { kind: "pull" };
}
