/**
 * Half-played puzzle drafts (4.6): the `puzzleDrafts` table (Dexie version 5, add-only), the repository's
 * draft store, a daily result taking its draft with it, and drafts staying out of backups.
 */
import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { dailyDraftId, DRAFT_KEEP_DAYS, packDraftId, puzzleDraft } from "@/domain/daily/drafts";
import { STUDY_DATA_VERSION } from "@/domain/study/user-data";
import { parseBackup, serializeBackup } from "./backup";
import { GospelLabsDatabase } from "./db";
import { DAILY_FROM_4_0, STUDY_FROM_4_0 } from "./legacy-fixtures";
import { createStudyRepository } from "./study-repository";
import { createTestStudyRepository } from "./study-test-utils";
import { createTestRepository } from "./test-utils";

const draft = (date = "2026-12-01", updatedAt = new Date("2026-12-01T15:01:00.000Z")) =>
  puzzleDraft({
    id: dailyDraftId(date),
    kind: "daily",
    date,
    puzzle: { id: "john-3-16", type: "verse-wordle" },
    startedAt: new Date("2026-12-01T15:00:00.000Z"),
    now: updatedAt,
    state: { guesses: ["light"] },
  });

const result = (date = "2026-12-01") => ({
  id: date,
  date,
  puzzleId: "john-3-16",
  type: "verse-wordle",
  startedAt: "2026-12-01T15:00:00.000Z",
  completedAt: "2026-12-01T15:03:00.000Z",
  updatedAt: "2026-12-01T15:03:00.000Z",
  outcome: "solved" as const,
  guesses: ["light", "loved"],
  marks: ["aaaaa", "ccccc"],
});

/** The schema of Gospel Labs 4.0–4.5 (Dexie versions 1–4), as those versions declared it. */
function declare4_5(db: Dexie) {
  db.version(1).stores({ investigations: "id, updatedAt, status" });
  db.version(2).stores({ studyProgress: "id, updatedAt", discoveries: "id, updatedAt, createdAt", personalConnections: "id, updatedAt", explorations: "id, kind, updatedAt" });
  db.version(3).stores({ journal: "id, updatedAt, createdAt" });
  db.version(4).stores({ dailyResults: "id, completedAt" });
  return db;
}

describe("the draft store", () => {
  it("saves, reads, and deletes a draft, per date and per pack puzzle", async () => {
    const { study } = createTestStudyRepository();
    expect(await study.drafts.get(dailyDraftId("2026-12-01"))).toBeUndefined();
    await study.drafts.save(draft());
    expect(await study.drafts.get(dailyDraftId("2026-12-01"))).toEqual(draft());
    const pack = { ...draft(), id: packDraftId("miracles", "lazarus"), kind: "pack" as const, date: undefined };
    await study.drafts.save(pack);
    expect((await study.drafts.get(packDraftId("miracles", "lazarus")))?.kind).toBe("pack");
    await study.drafts.delete(dailyDraftId("2026-12-01"));
    expect(await study.drafts.get(dailyDraftId("2026-12-01"))).toBeUndefined();
    expect(await study.drafts.get(packDraftId("miracles", "lazarus"))).toBeDefined();
  });

  it("reads a damaged draft as none, and replaces it on the next save", async () => {
    const { db, study } = createTestStudyRepository();
    await db.puzzleDrafts.put({ id: dailyDraftId("2026-12-01"), state: "not a state" } as never);
    expect(await study.drafts.get(dailyDraftId("2026-12-01"))).toBeUndefined();
    await study.drafts.save(draft());
    expect(await study.drafts.get(dailyDraftId("2026-12-01"))).toEqual(draft());
  });

  it(`clears drafts untouched for ${DRAFT_KEEP_DAYS} days when another is saved`, async () => {
    const { db, study } = createTestStudyRepository();
    await study.drafts.save(draft("2026-09-01", new Date("2026-09-01T12:00:00.000Z")));
    await study.drafts.save(draft("2026-10-15", new Date("2026-10-15T12:00:00.000Z")));
    await study.drafts.save(draft("2026-12-01"));
    expect((await db.puzzleDrafts.toArray()).map((record) => record.id).sort()).toEqual([dailyDraftId("2026-10-15"), dailyDraftId("2026-12-01")]);
  });

  it("goes with the date's result, in the same transaction, and is kept when that save fails", async () => {
    const { db, study } = createTestStudyRepository();
    await study.drafts.save(draft());
    await study.drafts.save(draft("2026-12-02"));
    await study.recordDailyResult(result());
    expect(await study.drafts.get(dailyDraftId("2026-12-01"))).toBeUndefined();
    // Another date's draft is left alone.
    expect(await study.drafts.get(dailyDraftId("2026-12-02"))).toBeDefined();

    // A result already stored (another tab): the draft goes, the stored result stays.
    await study.drafts.save(draft());
    await study.recordDailyResult({ ...result(), outcome: "revealed" });
    expect(await study.drafts.get(dailyDraftId("2026-12-01"))).toBeUndefined();
    expect((await study.daily.get("2026-12-01"))?.outcome).toBe("solved");

    // A stored result this version can't read: nothing is written, and the draft stays to carry on from.
    await db.dailyResults.put({ id: "2026-12-02", dataVersion: STUDY_DATA_VERSION + 1 } as never);
    await expect(study.recordDailyResult(result("2026-12-02"))).rejects.toMatchObject({ kind: "invalid-data" });
    expect(await study.drafts.get(dailyDraftId("2026-12-02"))).toBeDefined();
  });

  it("is never written for a date that already has a result (a tab still open after another finished)", async () => {
    const { db, study } = createTestStudyRepository();
    await study.recordDailyResult(result());
    expect(await study.drafts.save(draft())).toBeUndefined();
    expect(await db.puzzleDrafts.count()).toBe(0);
    // Another date, and pack drafts (no date), still save.
    expect(await study.drafts.save(draft("2026-12-02"))).toBeDefined();
    expect(await study.drafts.save({ ...draft(), id: packDraftId("miracles", "lazarus"), kind: "pack", date: undefined })).toBeDefined();
  });

  it("is never counted with the learner's data, and goes with Delete all data", async () => {
    const { db, study } = createTestStudyRepository();
    await study.drafts.save(draft());
    expect(await study.counts()).toEqual({ progress: 0, discoveries: 0, personalConnections: 0, explorations: 0, journal: 0, daily: 0 });
    expect(await study.deleteAll()).toBe(0);
    expect(await db.puzzleDrafts.count()).toBe(0);
  });
});

describe("drafts and backups", () => {
  it("are left out of an export", async () => {
    const { db, repository } = createTestRepository();
    const study = createStudyRepository(db);
    await study.recordDailyResult(result());
    await study.drafts.save(draft("2026-12-02"));
    const { backup, counts } = await repository.exportBackup("2026-12-02T12:00:00.000Z");
    const text = serializeBackup(backup);
    expect(text).not.toContain("daily:2026-12-02");
    expect(text).not.toMatch(/draft/i);
    expect(counts.daily).toBe(1);
  });

  it("are never imported, even from a file that has some, and are left alone by merge and replace", async () => {
    const { db, repository } = createTestRepository();
    const study = createStudyRepository(db);
    await study.drafts.save(draft("2026-12-02"));
    const file = JSON.parse(serializeBackup((await repository.exportBackup("2026-12-02T12:00:00.000Z")).backup));
    file.study = structuredClone(STUDY_FROM_4_0);
    // A hand-edited (or future) file with drafts in it: not Gospel Labs 4.6 backup data, so ignored.
    file.study.drafts = [draft("2026-12-03")];
    file.puzzleDrafts = [draft("2026-12-04")];
    const parsed = parseBackup(JSON.stringify(file));
    if (!parsed.ok) throw new Error(parsed.error.message);

    for (const mode of ["merge", "replace"] as const) {
      await repository.importBackup(parsed.backup, mode);
      expect((await db.puzzleDrafts.toArray()).map((record) => record.id)).toEqual([dailyDraftId("2026-12-02")]);
      expect((await study.daily.list()).records.map((record) => record.id).sort()).toEqual(DAILY_FROM_4_0.map((record) => record.id).sort());
    }
  });

  it("go with Delete everything", async () => {
    const { db, repository } = createTestRepository();
    await createStudyRepository(db).drafts.save(draft());
    const removed = await repository.deleteEverything();
    expect(Object.values(removed).reduce((sum, count) => sum + count, 0)).toBe(0);
    expect(await db.puzzleDrafts.count()).toBe(0);
  });
});

describe("database version 5 (4.6)", () => {
  it("upgrades a 4.5 database without touching its records, adding only the drafts table", async () => {
    const indexedDB = new IDBFactory();
    const name = `upgrade-5-${crypto.randomUUID()}`;
    const older = declare4_5(new Dexie(name, { indexedDB, IDBKeyRange }));
    const saved = { ...result(), dataVersion: STUDY_DATA_VERSION };
    const exploration = structuredClone(STUDY_FROM_4_0.explorations[0]);
    await older.table("dailyResults").put(saved);
    await older.table("explorations").put(exploration);
    const before = Object.fromEntries(await Promise.all(older.tables.map(async (table) => [table.name, await table.toArray()] as const)));
    const indexesBefore = Object.fromEntries(older.tables.map((table) => [table.name, table.schema.indexes.map((index) => index.name)]));
    older.close();

    const db = new GospelLabsDatabase(name, { indexedDB, IDBKeyRange });
    const study = createStudyRepository(db);
    expect(await db.dailyResults.get(saved.id)).toEqual(saved);
    // Every table 4.5 had is still there, with the same records and indexes.
    for (const [table, records] of Object.entries(before)) expect(await db.table(table).toArray()).toEqual(records);
    for (const [table, indexes] of Object.entries(indexesBefore)) expect(db.table(table).schema.indexes.map((index) => index.name)).toEqual(indexes);
    expect(db.tables.map((table) => table.name).sort()).toEqual([...Object.keys(before), "puzzleDrafts", "syncShadow"].sort());
    expect(db.verno).toBe(6);
    // The new table works at once.
    await study.drafts.save(draft("2026-12-02"));
    expect(await study.drafts.get(dailyDraftId("2026-12-02"))).toEqual(draft("2026-12-02"));
    db.close();
  });

  it("can still be opened by a 4.5 build after drafts were saved (rollback safety)", async () => {
    const indexedDB = new IDBFactory();
    const name = `rollback-5-${crypto.randomUUID()}`;
    const upgraded = new GospelLabsDatabase(name, { indexedDB, IDBKeyRange });
    const study = createStudyRepository(upgraded);
    await study.recordDailyResult(result());
    await study.drafts.save(draft("2026-12-02"));
    upgraded.close();

    const older = declare4_5(new Dexie(name, { indexedDB, IDBKeyRange }));
    expect(await older.table("dailyResults").get("2026-12-01")).toMatchObject({ outcome: "solved" });
    older.close();

    // The draft is still there for 4.6.
    const reopened = new GospelLabsDatabase(name, { indexedDB, IDBKeyRange });
    expect(await createStudyRepository(reopened).drafts.get(dailyDraftId("2026-12-02"))).toBeDefined();
    reopened.close();
  });
});
