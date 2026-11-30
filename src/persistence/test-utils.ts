/** Test helpers: an isolated in-memory IndexedDB per database, and a stand-in for localStorage. */
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { GospelLabsDatabase } from "./db";
import { createInvestigationRepository } from "./investigation-repository";
import type { UnsavedCopy } from "./unsaved-copy";

export function createTestDatabase(): GospelLabsDatabase {
  return new GospelLabsDatabase(`test-${crypto.randomUUID()}`, { indexedDB: new IDBFactory(), IDBKeyRange });
}

export function createTestRepository() {
  const db = createTestDatabase();
  return { db, repository: createInvestigationRepository(db) };
}

/** An in-memory stand-in for localStorage. */
export function memoryStore() {
  const items = new Map<string, string>();
  return {
    items,
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

/** A safety copy exactly as My research's editor (retired in 4.2) wrote one. */
export function putUnsavedCopy(store: ReturnType<typeof memoryStore>, copy: UnsavedCopy) {
  store.setItem(`gospel-labs:unsaved:${copy.investigation.id}`, JSON.stringify({ keptAt: "2026-10-21T09:00:00.000Z", ...copy }));
}
