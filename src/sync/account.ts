"use client";

/**
 * The SoftLocked account client and the sync controller. Loaded only when
 * someone signs in or is signed in (see status.ts and SyncBoot), so people who
 * stay local never download it.
 *
 * Sync runs on sign-in, when the app comes back into view or online, a few
 * seconds after any change to synced data, and from "Sync now". Only one
 * sync runs at a time across tabs (Web Locks).
 */
import Dexie from "dexie";
import PocketBase, { ClientResponseError, LocalAuthStore, type RecordModel } from "pocketbase";
import { getDatabase, getRepository } from "@/persistence/client";
import { ACCOUNT_APP, ACCOUNT_URL } from "./config";
import { clearShadow, pullSince, runSync, type PushItem, type PushResult, type Remote } from "./engine";
import type { RemoteDoc } from "./merge";
import { AUTH_STORAGE_KEY, notifyAccountChange, readSession, readSyncMeta, setSyncPhase, writeSyncMeta } from "./status";
import { SYNCED_TABLES } from "./stores";

let client: PocketBase | null = null;

function pb(): PocketBase {
  if (!client) {
    client = new PocketBase(ACCOUNT_URL, new LocalAuthStore(AUTH_STORAGE_KEY));
    // Sync sends overlapping requests on purpose; don't let the SDK cancel them.
    client.autoCancellation(false);
    client.authStore.onChange(() => notifyAccountChange());
  }
  return client;
}

// --- Errors ----------------------------------------------------------------------------------

const status = (error: unknown) => (error instanceof ClientResponseError ? error.status : -1);

/** A short message for a failed account request. */
export function describeAccountError(error: unknown): string {
  if (!(error instanceof ClientResponseError)) return "Something went wrong. Try again.";
  if (error.status === 0) return "Can’t reach the account server. Check your connection.";
  if (error.status === 429) return "Too many tries. Wait a minute, then try again.";
  const fields = (error.response?.data ?? {}) as Record<string, { code?: string; message?: string }>;
  if (fields.email?.code === "validation_not_unique") return "That email already has an account. Sign in instead.";
  if (fields.email) return "That doesn’t look like an email address.";
  if (fields.password?.code === "validation_length_out_of_range") return "Use at least 8 characters for your password.";
  if (fields.password) return fields.password.message ?? "That password can’t be used.";
  if (error.status === 400 && error.url.includes("auth-with-password")) return "Wrong email or password.";
  return error.response?.message || "Something went wrong. Try again.";
}

/** Waits and tries again when the server says to slow down (429). */
async function patiently<T>(request: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (status(error) !== 429 || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000 * 2 ** attempt));
    }
  }
}

// --- The server, as sync sees it -------------------------------------------------------------

const DOC_FIELDS = "id,store,key,data,clientUpdatedAt,deleted,updated";
const BATCH_SIZE = 50;

const toDoc = (record: RecordModel): RemoteDoc => ({
  id: record.id,
  store: record.store,
  key: record.key,
  data: record.data ?? null,
  clientUpdatedAt: record.clientUpdatedAt,
  deleted: !!record.deleted,
  updated: record.updated,
});

function remoteFor(userId: string): Remote {
  const docs = () => pb().collection("docs");
  const mine = (extra = "", params: Record<string, unknown> = {}) =>
    pb().filter(`owner = {:me} && app = {:app}${extra}`, { me: userId, app: ACCOUNT_APP, ...params });

  const find = async (item: PushItem) => {
    const found = await patiently(() =>
      docs().getList(1, 1, { filter: mine(" && store = {:store} && key = {:key}", { store: item.store, key: item.key }), fields: DOC_FIELDS, skipTotal: true }),
    );
    return found.items[0] ? toDoc(found.items[0]) : null;
  };

  const body = (item: PushItem) => ({ data: item.data, clientUpdatedAt: item.clientUpdatedAt, deleted: item.deleted });
  const full = (item: PushItem) => ({ owner: userId, app: ACCOUNT_APP, store: item.store, key: item.key, ...body(item) });

  /** One item on its own, so one refused write doesn't hold up the rest. */
  async function pushOne(item: PushItem): Promise<PushResult> {
    try {
      const saved = item.docId
        ? await patiently(() => docs().update(item.docId!, body(item), { fields: DOC_FIELDS }))
        : await patiently(() => docs().create(full(item), { fields: DOC_FIELDS }));
      return { ok: true, doc: toDoc(saved) };
    } catch (error) {
      // 409: a newer copy is saved. 400 on create: it exists already. Either way, reconcile with it.
      if (status(error) === 409 || status(error) === 400 || status(error) === 404) {
        const current = await find(item);
        if (current) return { ok: false, current };
        // Gone from the server (it was cleared): save it afresh.
        if (status(error) === 404 && item.docId) return pushOne({ ...item, docId: undefined });
        // The server refuses this record (e.g. too large): leave it here, unsent.
        if (status(error) === 400) return { ok: false, current: null };
      }
      throw error;
    }
  }

  return {
    async pull(since) {
      const records = await patiently(() =>
        docs().getFullList({ batch: 500, filter: since ? mine(" && updated >= {:since}", { since: pullSince(since) }) : mine(), sort: "updated,id", fields: DOC_FIELDS }),
      );
      return records.map(toDoc);
    },
    async push(items) {
      const results: PushResult[] = [];
      for (let start = 0; start < items.length; start += BATCH_SIZE) {
        const chunk = items.slice(start, start + BATCH_SIZE);
        try {
          const batch = pb().createBatch();
          for (const item of chunk) {
            if (item.docId) batch.collection("docs").update(item.docId, body(item), { fields: DOC_FIELDS });
            else batch.collection("docs").create(full(item), { fields: DOC_FIELDS });
          }
          const sent = await patiently(() => batch.send());
          results.push(...sent.map((entry) => ({ ok: true as const, doc: toDoc(entry.body as RecordModel) })));
        } catch (error) {
          // The batch is all-or-nothing: one stale record fails it, so send these one by one.
          if (status(error) !== 400 && status(error) !== 409) throw error;
          for (const item of chunk) results.push(await pushOne(item));
        }
      }
      return results;
    },
  };
}

// --- Sync controller -------------------------------------------------------------------------

const AFTER_CHANGE_MS = 4000;
const ON_RETURN_MIN_GAP_MS = 15_000;
let listening = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;
let again = false;
let refreshed = false;
let member = false;
let lastRun = 0;

function schedule(delay = AFTER_CHANGE_MS) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

const onStorageMutated = (parts: Record<string, unknown>) => {
  if (Object.keys(parts).some((part) => SYNCED_TABLES.some((table) => part.startsWith(`idb://${getDatabase().name}/${table}/`)))) schedule();
};
const onPreferences = () => schedule();
const onReturn = () => {
  if (document.visibilityState === "visible" && Date.now() - lastRun > ON_RETURN_MIN_GAP_MS) schedule(0);
};

function listen() {
  if (listening) return;
  listening = true;
  Dexie.on("storagemutated", onStorageMutated);
  window.addEventListener("gospel-labs:preferences-change", onPreferences);
  window.addEventListener("focus", onReturn);
  window.addEventListener("online", onReturn);
  document.addEventListener("visibilitychange", onReturn);
}

function stopListening() {
  if (!listening) return;
  listening = false;
  clearTimeout(timer);
  Dexie.on.storagemutated.unsubscribe(onStorageMutated);
  window.removeEventListener("gospel-labs:preferences-change", onPreferences);
  window.removeEventListener("focus", onReturn);
  window.removeEventListener("online", onReturn);
  document.removeEventListener("visibilitychange", onReturn);
}

/** Starts syncing for the signed-in account (no-op when signed out). */
export function startSync(): Promise<void> {
  if (!readSession()) return Promise.resolve();
  listen();
  return syncNow();
}

/** Syncs now; resolves when done. A call during a sync runs one more sync after it. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await withLock(syncOnce);
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

function withLock(task: () => Promise<void>): Promise<void> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks ? locks.request("gospel-labs:sync", task).then(() => undefined) : task();
}

/**
 * Joins Gospel Labs on the server if this account hasn't yet. "verify" if the email must be confirmed
 * first; "left" if this device synced this account before and the membership is gone, i.e. the data was
 * deleted from the server on another device (rejoining would quietly re-upload part of it).
 */
async function ensureMembership(userId: string): Promise<"member" | "verify" | "left"> {
  if (member) return "member";
  const memberships = pb().collection("memberships");
  const found = await patiently(() => memberships.getList(1, 1, { filter: pb().filter("user = {:me} && app = {:app}", { me: userId, app: ACCOUNT_APP }), skipTotal: true }));
  if (!found.items.length) {
    if (readSyncMeta()?.userId === userId) return "left";
    try {
      await patiently(() => memberships.create({ user: userId, app: ACCOUNT_APP }));
    } catch (error) {
      if (status(error) === 403) return "verify";
      // Another tab or device joined at the same moment.
      if (status(error) !== 400) throw error;
    }
  }
  member = true;
  return "member";
}

async function syncOnce(): Promise<void> {
  lastRun = Date.now();
  const session = readSession();
  if (!session) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    setSyncPhase("offline");
    return;
  }
  setSyncPhase("syncing");
  try {
    if (!refreshed) {
      // Keeps the sign-in fresh, and learns whether the email has been confirmed since.
      await patiently(() => pb().collection("users").authRefresh());
      refreshed = true;
    }
    const membership = await ensureMembership(session.id);
    if (membership === "verify") {
      setSyncPhase("verify");
      refreshed = false; // ask again next time: the email may be confirmed by then
      return;
    }
    if (membership === "left") {
      // Data here stays; signing in again starts afresh (a first sync merges).
      await forgetSignIn();
      setSyncPhase("expired", "Your synced data was deleted from the server. Sign in to sync again.");
      return;
    }
    // Wait for any research edits recovered from a closed page, so they're synced as stored.
    await getRepository().count();
    let meta = readSyncMeta();
    if (meta?.userId !== session.id) {
      await clearShadow(getDatabase());
      meta = { userId: session.id, cursor: null };
    }
    const result = await runSync(getDatabase(), remoteFor(session.id), { cursor: meta.cursor });
    writeSyncMeta({ userId: session.id, cursor: result.cursor, lastSyncedAt: Date.now() });
    setSyncPhase("idle");
  } catch (error) {
    if (status(error) === 401 || (status(error) === 404 && !refreshed)) {
      // The sign-in expired or the account is gone. Data here stays; signing in again resumes.
      await forgetSignIn();
      setSyncPhase("expired", "You were signed out. Sign in to sync again.");
    } else if (status(error) === 0) {
      setSyncPhase("offline");
    } else {
      setSyncPhase("error", error instanceof ClientResponseError ? describeAccountError(error) : "Couldn’t sync. It will try again later.");
    }
  }
}

/** Signs out on this device: the account and everything saved here stay. */
async function forgetSignIn(): Promise<void> {
  stopListening();
  pb().authStore.clear();
  refreshed = false;
  member = false;
  await clearShadow(getDatabase());
  writeSyncMeta(null);
}

// --- Account actions (Settings › Account) -----------------------------------------------------

async function signedIn(): Promise<void> {
  refreshed = true; // a fresh sign-in needs no refresh
  member = false;
  setSyncPhase("idle");
  await startSync();
}

export async function signIn(email: string, password: string): Promise<void> {
  await patiently(() => pb().collection("users").authWithPassword(email.trim(), password));
  await signedIn();
}

export async function createAccount(email: string, password: string): Promise<void> {
  const users = pb().collection("users");
  await users.create({ email: email.trim(), password, passwordConfirm: password });
  await users.authWithPassword(email.trim(), password);
  // Sends the confirmation email when the server can send mail; harmless when it can't.
  await users.requestVerification(email.trim()).catch(() => undefined);
  await signedIn();
}

export async function signInWithGoogle(): Promise<void> {
  await pb().collection("users").authWithOAuth2({ provider: "google" });
  await signedIn();
}

export async function resendConfirmation(): Promise<void> {
  const session = readSession();
  if (session) await patiently(() => pb().collection("users").requestVerification(session.email));
}

export async function requestPasswordReset(email: string): Promise<void> {
  await patiently(() => pb().collection("users").requestPasswordReset(email.trim()));
}

export async function confirmEmail(token: string): Promise<void> {
  await pb().collection("users").confirmVerification(token);
  if (readSession()) {
    refreshed = false;
    await startSync();
  }
}

export async function confirmPasswordReset(token: string, password: string): Promise<void> {
  await pb().collection("users").confirmPasswordReset(token, password, password);
}

export async function signOut(): Promise<void> {
  if (running) await running;
  // Waits for a sync in another tab too, so it can't write the shadow or cursor back after they're cleared.
  await withLock(forgetSignIn);
  setSyncPhase("idle");
}

/** Leaves Gospel Labs on the server, which deletes its synced data there; this device keeps its copy. */
export async function deleteServerData(): Promise<void> {
  const session = readSession();
  if (!session) return;
  if (running) await running;
  const memberships = pb().collection("memberships");
  const found = await memberships.getFullList({ filter: pb().filter("user = {:me} && app = {:app}", { me: session.id, app: ACCOUNT_APP }) });
  for (const membership of found) await memberships.delete(membership.id);
  await signOut();
}

/** Deletes the whole SoftLocked account (every app's data on the server); this device keeps its copy. */
export async function deleteAccount(): Promise<void> {
  const session = readSession();
  if (!session) return;
  if (running) await running;
  await pb().collection("users").delete(session.id);
  await signOut();
}
