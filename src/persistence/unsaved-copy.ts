/**
 * Synchronous safety copies of research edits that hadn't reached IndexedDB
 * when a page closed (localStorage, "gospel-labs:unsaved:<id>").
 *
 * My research's editor wrote them until it was retired in 4.2; nothing
 * writes them now, but a device may still hold some. recovery.ts saves each
 * one into the database (as a separate "(recovered)" project if it conflicts),
 * so they end up in backups instead of stranded here.
 */
import { investigationSchema, type Investigation } from "@/domain/investigation";

const PREFIX = "gospel-labs:unsaved:";

export interface UnsavedCopy {
  investigation: Investigation;
  /** The stored version (its updatedAt) these edits continue from, or null for a never-saved draft. */
  basedOn: string | null;
  /** When the copy was made (ISO time). */
  keptAt?: string;
}

type KeyValueStore = Pick<Storage, "getItem" | "removeItem">;

/** Storage that can also list its keys (localStorage does). */
export type CopyStore = KeyValueStore & Pick<Storage, "length" | "key">;

/** localStorage, or null where it's unavailable (private modes, blocked storage). */
function defaultStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function dropUnsavedCopy(id: string, store: KeyValueStore | null = defaultStore()): void {
  try {
    store?.removeItem(PREFIX + id);
  } catch {
    // Nothing to do.
  }
}

/** The safety copy for an investigation, if one is waiting. Invalid copies are discarded. */
export function readUnsavedCopy(id: string, store: KeyValueStore | null = defaultStore()): UnsavedCopy | null {
  let raw: string | null = null;
  try {
    raw = store?.getItem(PREFIX + id) ?? null;
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    const data = JSON.parse(raw) as { investigation?: unknown; basedOn?: unknown; keptAt?: unknown };
    const result = investigationSchema.safeParse(data.investigation);
    const basedOn = typeof data.basedOn === "string" ? data.basedOn : null;
    const keptAt = typeof data.keptAt === "string" ? data.keptAt : undefined;
    if (result.success && result.data.id === id) return { investigation: result.data, basedOn, ...(keptAt && { keptAt }) };
  } catch {
    // Fall through: unreadable.
  }
  dropUnsavedCopy(id, store);
  return null;
}

/** Ids of investigations with a safety copy waiting. */
export function unsavedCopyIds(store: CopyStore | null = defaultStore() as Storage | null): string[] {
  const ids: string[] = [];
  try {
    for (let index = 0; store && index < store.length; index++) {
      const key = store.key(index);
      if (key?.startsWith(PREFIX)) ids.push(key.slice(PREFIX.length));
    }
  } catch {
    // Unavailable storage: nothing to recover.
  }
  return ids;
}

/**
 * Removes every safety copy. Deleting everything, and replacing everything
 * from a backup, call it, so deleted research can't come back from one.
 */
export function clearUnsavedCopies(store: CopyStore | null = defaultStore() as Storage | null): void {
  for (const id of unsavedCopyIds(store)) dropUnsavedCopy(id, store);
}
