/**
 * What syncs, and how each kind is read and written on this device.
 *
 * Synced: the same personal data a backup holds (research notebooks, study
 * progress and puzzle-pack/case progress, Discovery Cards, Map connections,
 * explorations, the journal, and daily puzzle history), plus the settings
 * that belong to the learner rather than the device (name, difficulty, side
 * questions, streak shown or hidden).
 *
 * Not synced: half-played puzzle drafts, theme and motion (a phone and a
 * laptop often want different ones), when the Map was last opened, and other
 * per-device UI state.
 */
import type { Table } from "dexie";
import { isNewerStamp, RECORD_RULES, type DataKind } from "@/persistence/backup";
import type { GospelLabsDatabase } from "@/persistence/db";
import { preferencesSchema, readPreferences, updatePreferences, type Preferences } from "@/lib/preferences";
import type { MergeRule } from "./merge";

export interface StoreAdapter {
  /** The `store` name on the server: the local table's name. */
  store: string;
  rule: MergeRule;
  preferRemoteOnFirstSync?: boolean;
  /** The Dexie table, for stores in IndexedDB (read and written in one transaction). */
  table?: (db: GospelLabsDatabase) => Table<unknown, string>;
  /** Every record stored here, by key. */
  readAll(db: GospelLabsDatabase): Promise<Map<string, unknown>>;
  /** The server's data as a record to store here, or null if this version can't use it. */
  accept(data: unknown, key: string): unknown;
  write(db: GospelLabsDatabase, puts: unknown[], deletes: string[]): Promise<void>;
  /** Records here carry their own change time (`updatedAt`); settings don't. */
  timed: boolean;
}

const TABLES: Record<DataKind, keyof GospelLabsDatabase> = {
  investigations: "investigations",
  progress: "studyProgress",
  discoveries: "discoveries",
  personalConnections: "personalConnections",
  explorations: "explorations",
  journal: "journal",
  daily: "dailyResults",
};

function tableAdapter(kind: DataKind): StoreAdapter {
  const { schema, dataVersion, merge } = RECORD_RULES[kind];
  const table = (db: GospelLabsDatabase) => db[TABLES[kind]] as unknown as Table<unknown, string>;
  return {
    store: TABLES[kind] as string,
    rule: merge ?? "newest",
    table,
    timed: true,
    async readAll(db) {
      const records = (await table(db).toArray()) as { id: string }[];
      return new Map(records.map((record) => [record.id, record]));
    },
    accept(data, key) {
      if (!data || typeof data !== "object" || (data as { id?: unknown }).id !== key) return null;
      // Kept as stored, like an export: a newer version's record is kept even if this one can't read it.
      return isNewerStamp(data, dataVersion) || schema.safeParse(data).success ? data : null;
    },
    async write(db, puts, deletes) {
      if (puts.length) await table(db).bulkPut(puts);
      if (deletes.length) await table(db).bulkDelete(deletes);
    },
  };
}

/** The settings that follow the learner between devices. */
export const SYNCED_PREFERENCES = ["displayName", "difficulty", "hideStreak", "activity"] as const;
type SyncedPreferences = Partial<Pick<Preferences, (typeof SYNCED_PREFERENCES)[number]>>;
export const PREFERENCES_KEY = "settings";

/** True when `parsed` keeps every value `raw` gave (an object may gain defaults and drop keys this version doesn't know). */
function kept(raw: unknown, parsed: unknown): boolean {
  if (raw && parsed && typeof raw === "object" && typeof parsed === "object" && !Array.isArray(raw) && !Array.isArray(parsed)) {
    const given = raw as Record<string, unknown>;
    return Object.entries(parsed).every(([key, value]) => !(key in given) || kept(given[key], value));
  }
  return Object.is(raw, parsed);
}

/** A synced setting as this version stores it, or undefined if this version doesn't know the value (e.g. a newer difficulty). */
function knownSetting(name: (typeof SYNCED_PREFERENCES)[number], raw: unknown): { value: unknown } | undefined {
  // The schema replaces a value it doesn't know with the default; that counts as unknown here.
  const result = preferencesSchema.shape[name].safeParse(raw);
  return result.success && kept(raw, result.data) ? { value: result.data } : undefined;
}

const preferencesAdapter: StoreAdapter = {
  store: "preferences",
  rule: "newest",
  // A device joining the account takes the account's settings rather than its own defaults.
  preferRemoteOnFirstSync: true,
  timed: false,
  async readAll() {
    const current = readPreferences();
    const synced: SyncedPreferences = {};
    for (const name of SYNCED_PREFERENCES) if (current[name] !== undefined) Object.assign(synced, { [name]: current[name] });
    return new Map([[PREFERENCES_KEY, synced]]);
  },
  accept(data, key) {
    if (key !== PREFERENCES_KEY || !data || typeof data !== "object" || Array.isArray(data)) return null;
    const value = data as Record<string, unknown>;
    // A setting this version doesn't know keeps its value here, so it's neither reset nor sent back
    // (what's accepted is exactly what this device will hold, so its fingerprint matches afterwards).
    const current = readPreferences();
    const accepted: SyncedPreferences = {};
    for (const name of SYNCED_PREFERENCES) {
      const known = name in value ? knownSetting(name, value[name]) : { value: undefined };
      const next = known ? known.value : current[name];
      if (next !== undefined) Object.assign(accepted, { [name]: next });
    }
    return accepted;
  },
  async write(_db, puts) {
    const incoming = puts[0] as SyncedPreferences | undefined;
    if (!incoming) return; // settings are never deleted
    // A missing display name means none was set.
    updatePreferences({ displayName: undefined, ...incoming });
  },
};

export const STORE_ADAPTERS: readonly StoreAdapter[] = [
  ...(Object.keys(TABLES) as DataKind[]).map(tableAdapter),
  preferencesAdapter,
];

/** The local tables that sync, for noticing writes (Dexie's storagemutated parts name them). */
export const SYNCED_TABLES: readonly string[] = Object.values(TABLES) as string[];
