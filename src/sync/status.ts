"use client";

/**
 * The account's state as the rest of the app sees it, without loading the
 * account client: whether someone is signed in (read from the sign-in the
 * client saved in localStorage), when this device last synced, and what sync
 * is doing now. People who never sign in never load more than this file.
 */
import { useSyncExternalStore } from "react";

/** Where the account client keeps the sign-in (PocketBase's LocalAuthStore: {token, record}). */
export const AUTH_STORAGE_KEY = "gospel-labs:account";
/** This device's sync bookkeeping. */
export const SYNC_STORAGE_KEY = "gospel-labs:sync";
const CHANGE_EVENT = "gospel-labs:account-change";

export interface Session {
  id: string;
  email: string;
  verified: boolean;
}

export interface SyncMeta {
  /** Whose data the shadow and cursor describe. */
  userId: string;
  /** The newest server `updated` this device has. */
  cursor: string | null;
  lastSyncedAt?: number;
}

export type SyncPhase =
  | "idle"
  | "syncing"
  | "offline"
  /** Signed in, but the email must be confirmed before Gospel Labs can sync. */
  | "verify"
  /** The sign-in expired or the account is gone; signing in again resumes. */
  | "expired"
  | "error";

export interface AccountState {
  session: Session | null;
  lastSyncedAt: number | null;
  phase: SyncPhase;
  message: string | null;
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse<T>(raw: string | null): T | null {
  try {
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function readSession(): Session | null {
  const saved = parse<{ token?: string; record?: { id?: string; email?: string; verified?: boolean } }>(read(AUTH_STORAGE_KEY));
  if (!saved?.token || !saved.record?.id) return null;
  return { id: saved.record.id, email: saved.record.email ?? "", verified: !!saved.record.verified };
}

export function readSyncMeta(): SyncMeta | null {
  return parse<SyncMeta>(read(SYNC_STORAGE_KEY));
}

export function writeSyncMeta(meta: SyncMeta | null): void {
  try {
    if (meta) window.localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(meta));
    else window.localStorage.removeItem(SYNC_STORAGE_KEY);
  } catch {
    // Storage blocked: sync starts over next visit, which is safe (a first sync merges).
  }
  notifyAccountChange();
}

let phase: SyncPhase = "idle";
let message: string | null = null;

export function setSyncPhase(next: SyncPhase, nextMessage: string | null = null): void {
  phase = next;
  message = nextMessage;
  notifyAccountChange();
}

export function notifyAccountChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

let cachedKey = "";
let cached: AccountState = { session: null, lastSyncedAt: null, phase: "idle", message: null };
const SERVER_STATE: AccountState = cached;

export function readAccountState(): AccountState {
  const auth = read(AUTH_STORAGE_KEY);
  const sync = read(SYNC_STORAGE_KEY);
  const key = JSON.stringify([auth, sync, phase, message]);
  if (key !== cachedKey) {
    cachedKey = key;
    const session = readSession();
    const meta = readSyncMeta();
    cached = {
      session,
      lastSyncedAt: session && meta?.userId === session.id ? (meta.lastSyncedAt ?? null) : null,
      // Signed out: only "you were signed out" is worth showing.
      phase: session || phase === "expired" ? phase : "idle",
      message: session || phase === "expired" ? message : null,
    };
  }
  return cached;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The account's state; re-renders when it changes here or in another tab. Signed out during server rendering. */
export function useAccount(): AccountState {
  return useSyncExternalStore(subscribe, readAccountState, () => SERVER_STATE);
}
