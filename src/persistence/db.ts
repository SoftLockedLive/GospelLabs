/**
 * IndexedDB schema (via Dexie). Personal data lives here; curated content
 * (question bank, study investigations, attributes, passages) is static JSON
 * and is never stored in this database.
 *
 * Version history (never edit an existing version; add a new one):
 *   1  Gospel Labs 1.0/1.1: `investigations` (research notebooks).
 *   2  Gospel Labs 2.0: adds `studyProgress`, `discoveries`,
 *      `personalConnections`, and `explorations`. Purely additive: the
 *      investigations table and its records are untouched, so no data
 *      migration runs. Dexie 4 opens a database at a higher version than it
 *      declares, so a 1.1 tab (or a rollback to 1.1) can still open this
 *      database and read investigations; it simply ignores the new tables.
 *   3  Gospel Labs 3.0: adds `journal` (Journal entries in the Notebook).
 *      Purely additive, like version 2: no other table or record changes, so
 *      no data migration runs, and a 1.1 or 2.0–2.2 tab (or a rollback) can
 *      still open this database and read everything else; it simply ignores
 *      the journal table (so a backup it exports leaves the journal out).
 *   4  Gospel Labs 4.0: adds `dailyResults` (daily puzzle history, one record
 *      per date, keyed by the date). Purely additive, like versions 2 and 3:
 *      no other table or record changes, and older tabs (or a rollback) can
 *      still open the database and ignore the new table.
 *   5  Gospel Labs 4.6: adds `puzzleDrafts` (a half-played puzzle, one per
 *      daily date or pack puzzle, so a reload carries on). Purely additive,
 *      like versions 2–4: no other table or record changes, so no data
 *      migration runs, and a 4.5 tab (or a rollback) still opens the database
 *      and ignores the table. Drafts are device state: never in a backup.
 *   6  Accounts: adds `syncShadow` (for each synced record, the version this
 *      device last agreed with the account server; see src/sync/merge.ts).
 *      Purely additive, like versions 2–5. Device state: never in a backup,
 *      emptied on sign-out, and untouched by Delete everything (so the delete
 *      reaches the server).
 *
 * New fields inside a record don't need a database version: their defaults
 * are filled in when older records are read (see the Zod schemas).
 */
import Dexie, { type DexieOptions, type Table } from "dexie";
import type { PuzzleDraft } from "@/domain/daily/drafts";
import type { DailyResult } from "@/domain/daily/results";
import type { Investigation } from "@/domain/investigation";
import type { JournalEntry } from "@/domain/study/journal";
import type { DiscoveryCard, Exploration, PersonalConnection, StudyProgress } from "@/domain/study/user-data";
import type { ShadowEntry } from "@/sync/merge";

export const DATABASE_NAME = "gospel-labs";

export class GospelLabsDatabase extends Dexie {
  investigations!: Table<Investigation, string>;
  studyProgress!: Table<StudyProgress, string>;
  discoveries!: Table<DiscoveryCard, string>;
  personalConnections!: Table<PersonalConnection, string>;
  explorations!: Table<Exploration, string>;
  journal!: Table<JournalEntry, string>;
  dailyResults!: Table<DailyResult, string>;
  puzzleDrafts!: Table<PuzzleDraft, string>;
  syncShadow!: Table<ShadowEntry, string>;

  constructor(name: string = DATABASE_NAME, options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({
      // Primary key first, then indexes used for sorting and filtering.
      investigations: "id, updatedAt, status",
    });
    this.version(2).stores({
      studyProgress: "id, updatedAt",
      discoveries: "id, updatedAt, createdAt",
      personalConnections: "id, updatedAt",
      explorations: "id, kind, updatedAt",
    });
    this.version(3).stores({
      journal: "id, updatedAt, createdAt",
    });
    this.version(4).stores({
      // The id is the puzzle's date ("2026-11-30").
      dailyResults: "id, completedAt",
    });
    this.version(5).stores({
      // "daily:2026-11-30" or "pack:<pack>:<puzzle>"; updatedAt for clearing old drafts.
      puzzleDrafts: "id, updatedAt",
    });
    this.version(6).stores({
      // "<store>/<key>", e.g. "journal/abc123".
      syncShadow: "id",
    });
  }
}
