/**
 * Whole backups against a real (in-memory) IndexedDB: export, import in both
 * modes, previews, atomic rollback, and deleting everything, across the
 * investigations and all five study tables.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { RECORD_DATA_VERSION, type Investigation } from "@/domain/investigation";
import { z } from "zod";
import { discoveryCardSchema, explorationSchema, STUDY_DATA_VERSION } from "@/domain/study/user-data";
import { withSolvedPuzzle } from "@/domain/daily/packs";
import { newCaseExploration } from "@/domain/study/case-files";
import { createStudyRepository } from "./study-repository";
import { richInvestigation } from "@/domain/test-fixtures";
import { describeStored, parseBackup, planRecords, RECORD_RULES, serializeBackup, STUDY_KINDS, type ParsedBackup, type StudyData, type StudyKind } from "./backup";
import type { GospelLabsDatabase } from "./db";
import {
  BACKUP_FROM_1_0,
  BACKUP_FROM_1_1,
  BACKUP_FROM_2_0,
  BACKUP_FROM_3_0,
  BACKUP_FROM_4_0,
  BACKUP_V2_BEFORE_CONNECTIONS,
  BACKUP_V2_BEFORE_REFLECTION,
  BACKUP_V2_BEFORE_TRAILS,
  PREFERENCES_FROM_2_0,
  RECORD_BEFORE_CONNECTIONS_AS_READ,
  RECORD_BEFORE_REFLECTION_AS_READ,
  RECORD_BEFORE_TRAILS_AS_READ,
  RECORD_FROM_1_0_AS_READ,
  RECORD_FROM_1_1,
  RECORD_FROM_1_1_AS_READ,
  STUDY_FROM_2_0,
  STUDY_FROM_3_0,
  STUDY_FROM_4_0,
  DAILY_FROM_4_0,
} from "./legacy-fixtures";
import { deleteEverything, importBackup } from "./full-backup";
import { createTestRepository, memoryStore, putUnsavedCopy } from "./test-utils";
import { unsavedCopyIds } from "./unsaved-copy";

afterEach(() => vi.restoreAllMocks());

const EXPORTED_AT = "2026-10-26T12:00:00.000Z";

const TABLES: Record<StudyKind, "studyProgress" | "discoveries" | "personalConnections" | "explorations" | "journal" | "dailyResults"> = {
  progress: "studyProgress",
  discoveries: "discoveries",
  personalConnections: "personalConnections",
  explorations: "explorations",
  journal: "journal",
  daily: "dailyResults",
};
const ALL_TABLES = ["investigations", ...Object.values(TABLES)] as const;

/** Every kind of study record: the 2.0 data, two journal entries, and two daily puzzle results. */
const studyFixture = () => structuredClone(STUDY_FROM_4_0) as unknown as StudyData;

/** Stores records directly, exactly as given. */
async function putRaw(db: GospelLabsDatabase, table: (typeof ALL_TABLES)[number], records: readonly unknown[]) {
  await (db[table] as unknown as { bulkPut: (records: unknown[]) => Promise<unknown> }).bulkPut(structuredClone([...records]));
}

async function seedStudy(db: GospelLabsDatabase, study: StudyData = studyFixture()) {
  for (const kind of STUDY_KINDS) await putRaw(db, TABLES[kind], study[kind]);
}

/** Every table's raw contents, for comparing before and after. */
async function contents(db: GospelLabsDatabase) {
  const entries = await Promise.all(ALL_TABLES.map(async (name) => [name, await db[name].toArray()] as const));
  return Object.fromEntries(entries);
}

function parsed(text: string): ParsedBackup {
  const result = parseBackup(text);
  if (!result.ok) throw new Error(result.error.message);
  return result.backup;
}

async function exportText(repository: ReturnType<typeof createTestRepository>["repository"]) {
  const { backup } = await repository.exportBackup(EXPORTED_AT, { preferences: PREFERENCES_FROM_2_0 });
  return serializeBackup(backup);
}

const kindSummary = (added = 0, updated = 0, kept = 0, removed = 0) => ({ added, updated, kept, removed });

describe("export", () => {
  it("includes every table, every record exactly as stored, and the given preferences", async () => {
    const { db, repository } = createTestRepository();
    const withFutureField = { ...richInvestigation("a"), laterField: [1, 2] } as Investigation;
    await putRaw(db, "investigations", [withFutureField]);
    const study = studyFixture();
    study.discoveries = study.discoveries.map((card) => ({ ...card, futureField: "kept", origin: { ...card.origin, extra: 1 } }));
    await seedStudy(db, study);

    const { backup, counts, unreadable } = await repository.exportBackup(EXPORTED_AT, { preferences: PREFERENCES_FROM_2_0 });
    expect(backup).toEqual({
      format: "gospel-labs-backup",
      version: 5,
      exportedAt: EXPORTED_AT,
      investigations: [withFutureField],
      study: {
        ...study,
        // Most recently updated first, like everywhere else.
        explorations: [...study.explorations].reverse(),
      },
      preferences: PREFERENCES_FROM_2_0,
    });
    expect(counts).toEqual({ investigations: 1, progress: 1, discoveries: 1, personalConnections: 1, explorations: 2, journal: 2, daily: 2 });
    expect(unreadable).toBe(0);
  });

  it("leaves damaged records out and counts them by kind", async () => {
    const { db, repository } = createTestRepository();
    await seedStudy(db);
    await putRaw(db, "discoveries", [{ id: "damaged-card" }]);
    await putRaw(db, "investigations", [{ id: "damaged-investigation" }]);
    const { backup, unreadable, unreadableByKind } = await repository.exportBackup(EXPORTED_AT);
    expect(backup.study.discoveries.map((card) => card.id)).toEqual([STUDY_FROM_2_0.discoveries[0].id]);
    expect(backup.investigations).toEqual([]);
    expect(unreadable).toBe(2);
    expect(unreadableByKind).toMatchObject({ investigations: 1, discoveries: 1, progress: 0 });
  });

  it("keeps records saved by a newer version, even ones this version can't read", async () => {
    const { db, repository } = createTestRepository();
    const fromTheFuture = { id: "future", dataVersion: STUDY_DATA_VERSION + 1, shape: "unknown to this version" };
    await putRaw(db, "personalConnections", [fromTheFuture]);
    const { backup, unreadable } = await repository.exportBackup(EXPORTED_AT);
    expect(backup.study.personalConnections).toEqual([fromTheFuture]);
    expect(unreadable).toBe(0);
    // This version then skips it on import rather than writing it back over anything.
    expect(parsed(serializeBackup(backup)).studySkipped).toEqual([
      expect.objectContaining({ kind: "personalConnections", id: "future", reason: expect.stringContaining("newer version") }),
    ]);
  });
});

describe("export → delete everything → import → export", () => {
  it.each(["merge", "replace"] as const)("reproduces everything exactly (%s)", async (mode) => {
    const { db, repository } = createTestRepository();
    for (const id of ["a", "b"]) await repository.save(richInvestigation(id), null);
    await putRaw(db, "investigations", [RECORD_FROM_1_1]);
    const study = studyFixture();
    // Fields a newer version added at the top level of each kind of record are kept.
    for (const kind of STUDY_KINDS) {
      (study as Record<StudyKind, unknown[]>)[kind] = study[kind].map((record) => ({ ...record, futureField: { kind } }));
    }
    await seedStudy(db, study);

    const first = await exportText(repository);
    expect(await repository.deleteEverything()).toEqual({
      investigations: 3,
      progress: 1,
      discoveries: 1,
      personalConnections: 1,
      explorations: 2,
      journal: 2,
      daily: 2,
    });
    expect(await repository.countEverything()).toEqual({
      investigations: 0,
      progress: 0,
      discoveries: 0,
      personalConnections: 0,
      explorations: 0,
      journal: 0,
      daily: 0,
    });

    const summary = await repository.importBackup(parsed(first), mode);
    expect(summary.total).toEqual(kindSummary(12));
    expect(summary.kinds.journal).toEqual(kindSummary(2));
    const second = await exportText(repository);
    expect(JSON.parse(second)).toEqual(JSON.parse(first));
    expect(JSON.parse(second).study.discoveries[0].futureField).toEqual({ kind: "discoveries" });
    expect(JSON.parse(second).study.journal).toEqual(study.journal);
  });

  it("re-importing the same backup with merge changes nothing", async () => {
    const { db, repository } = createTestRepository();
    await repository.save(richInvestigation("a"), null);
    await seedStudy(db);
    const text = await exportText(repository);
    const before = await contents(db);

    const summary = await repository.importBackup(parsed(text), "merge");
    expect(summary.total).toEqual(kindSummary(0, 0, 10));
    expect(await contents(db)).toEqual(before);
  });
});

describe("importing older backups", () => {
  it.each([
    ["1.0", BACKUP_FROM_1_0, RECORD_FROM_1_0_AS_READ],
    ["1.1 before trails", BACKUP_V2_BEFORE_TRAILS, RECORD_BEFORE_TRAILS_AS_READ],
    ["1.1 before connections", BACKUP_V2_BEFORE_CONNECTIONS, RECORD_BEFORE_CONNECTIONS_AS_READ],
    ["1.1 before reflection", BACKUP_V2_BEFORE_REFLECTION, RECORD_BEFORE_REFLECTION_AS_READ],
    ["1.1 as released", BACKUP_FROM_1_1, RECORD_FROM_1_1_AS_READ],
  ])("merges a %s backup alongside study data, which it leaves alone", async (_name, text, asRead) => {
    const { db, repository } = createTestRepository();
    await seedStudy(db);
    const study = (await contents(db)) as Record<string, unknown[]>;

    const summary = await repository.importBackup(parsed(text), "merge");
    expect(summary.kinds.investigations).toEqual(kindSummary(1));
    expect(summary.kinds.discoveries).toEqual(kindSummary());
    expect(await repository.get(asRead.id)).toEqual({
      status: "found",
      // Written by this version, so stamped with its record format.
      investigation: { ...asRead, dataVersion: RECORD_DATA_VERSION },
    });
    for (const table of Object.values(TABLES)) expect(await db[table].toArray()).toEqual(study[table]);
  });

  it("replacing with a 1.0 backup deletes the study data too, and says so first", async () => {
    const { db, repository } = createTestRepository();
    await seedStudy(db);
    const backup = parsed(BACKUP_FROM_1_0);

    const preview = await repository.previewBackup(backup, "replace");
    expect(preview.kinds).toEqual({
      investigations: kindSummary(1),
      progress: kindSummary(0, 0, 0, 1),
      discoveries: kindSummary(0, 0, 0, 1),
      personalConnections: kindSummary(0, 0, 0, 1),
      explorations: kindSummary(0, 0, 0, 2),
      journal: kindSummary(0, 0, 0, 2),
      daily: kindSummary(0, 0, 0, 2),
    });
    expect(await repository.importBackup(backup, "replace")).toEqual(preview);
    expect(await repository.countEverything()).toEqual({
      investigations: 1,
      progress: 0,
      discoveries: 0,
      personalConnections: 0,
      explorations: 0,
      journal: 0,
      daily: 0,
    });
  });

  it("restores a 2.0 backup (version 3) into an empty database exactly, with an empty journal", async () => {
    const { db, repository } = createTestRepository();
    const summary = await repository.importBackup(parsed(BACKUP_FROM_2_0), "replace");
    expect(summary.total).toEqual(kindSummary(6));
    expect(summary.kinds.journal).toEqual(kindSummary());
    expect(await db.investigations.toArray()).toEqual([RECORD_FROM_1_1]);
    const study: Partial<Record<StudyKind, readonly { id: string }[]>> = STUDY_FROM_2_0;
    for (const kind of STUDY_KINDS) {
      expect(await db[TABLES[kind]].toArray()).toEqual([...(study[kind] ?? [])].sort((a, b) => a.id.localeCompare(b.id)));
    }
    expect(await db.journal.count()).toBe(0);
  });

  it("merging a 2.0 backup (version 3) leaves the journal alone; replacing says first that it deletes it", async () => {
    const { db, repository } = createTestRepository();
    await seedStudy(db);
    const journal = await db.journal.toArray();
    const backup = parsed(BACKUP_FROM_2_0);

    expect((await repository.previewBackup(backup, "merge")).kinds.journal).toEqual(kindSummary());
    expect((await repository.previewBackup(backup, "replace")).kinds.journal).toEqual(kindSummary(0, 0, 0, 2));
    await repository.importBackup(backup, "merge");
    expect(await db.journal.toArray()).toEqual(journal);
    await repository.importBackup(backup, "replace");
    expect(await db.journal.count()).toBe(0);
  });

  it("restores a 3.0 backup (version 4) into an empty database exactly, journal included", async () => {
    const { db, repository } = createTestRepository();
    const summary = await repository.importBackup(parsed(BACKUP_FROM_3_0), "replace");
    expect(summary.total).toEqual(kindSummary(8));
    expect(summary.kinds.journal).toEqual(kindSummary(2));
    for (const kind of STUDY_KINDS) {
      const records: readonly { id: string }[] = (STUDY_FROM_3_0 as Partial<Record<StudyKind, readonly { id: string }[]>>)[kind] ?? [];
      expect(await db[TABLES[kind]].toArray()).toEqual([...records].sort((a, b) => a.id.localeCompare(b.id)));
    }
  });
});

/** One record of each kind, and how to edit it. */
const EDITS: Record<StudyKind, (record: never) => object> = {
  progress: (record: StudyData["progress"][number]) => ({ ...record, difficulty: "hard" }),
  discoveries: (record: StudyData["discoveries"][number]) => ({ ...record, notes: "Edited" }),
  personalConnections: (record: StudyData["personalConnections"][number]) => ({ ...record, note: "Edited" }),
  explorations: (record: StudyData["explorations"][number]) => ({ ...record, note: "Edited" }),
  journal: (record: StudyData["journal"][number]) => ({ ...record, text: "Edited" }),
  daily: (record: StudyData["daily"][number]) => ({ ...record, outcome: "revealed" }),
};

// Daily results merge by first completion instead (below).
describe.each(STUDY_KINDS.filter((kind) => kind !== "daily"))("merging %s", (kind) => {
  const table = TABLES[kind];
  const base = () => ({ ...studyFixture()[kind][0], updatedAt: "2026-10-20T00:00:00.000Z" }) as { id: string; updatedAt: string };
  const edited = (updatedAt: string) => ({ ...EDITS[kind](base() as never), updatedAt }) as unknown as { id: string };
  const importOne = (repository: ReturnType<typeof createTestRepository>["repository"], record: object) =>
    repository.importBackup({ investigations: [], study: { [kind]: [record] } }, "merge");

  it("adds a record that isn't stored", async () => {
    const { db, repository } = createTestRepository();
    const summary = await importOne(repository, base());
    expect(summary.kinds[kind]).toEqual(kindSummary(1));
    expect(await db[table].get(base().id)).toEqual(base());
  });

  it("takes the backup's copy when it was updated more recently", async () => {
    const { db, repository } = createTestRepository();
    await putRaw(db, table, [base()]);
    const newer = edited("2026-10-21T00:00:00.000Z");
    expect((await importOne(repository, newer)).kinds[kind]).toEqual(kindSummary(0, 1));
    expect(await db[table].get(base().id)).toEqual(newer);
  });

  it("keeps the stored copy when it is newer, or updated at the same moment", async () => {
    const { db, repository } = createTestRepository();
    await putRaw(db, table, [base()]);
    expect((await importOne(repository, edited("2026-10-19T00:00:00.000Z"))).kinds[kind]).toEqual(kindSummary(0, 0, 1));
    // The same moment written differently is still a tie.
    expect((await importOne(repository, edited("2026-10-20T00:00:00Z"))).kinds[kind]).toEqual(kindSummary(0, 0, 1));
    expect(await db[table].get(base().id)).toEqual(base());
  });

  it("never replaces a stored record saved by a newer version, even one it can't read", async () => {
    const { db, repository } = createTestRepository();
    const newer = RECORD_RULES[kind].dataVersion + 1;
    const readable = { ...base(), dataVersion: newer };
    const unreadable = { id: "unreadable-future", dataVersion: newer };
    await putRaw(db, table, [readable, unreadable]);
    const summary = await repository.importBackup(
      { investigations: [], study: { [kind]: [edited("2030-01-01T00:00:00.000Z"), { ...base(), id: "unreadable-future", updatedAt: "2030-01-01T00:00:00.000Z" }] } },
      "merge",
    );
    expect(summary.kinds[kind]).toEqual(kindSummary(0, 0, 2));
    expect(await db[table].get(base().id)).toEqual(readable);
    expect(await db[table].get("unreadable-future")).toEqual(unreadable);
  });

  it("replaces a damaged stored record with the backup's valid copy, counted as updated", async () => {
    const { db, repository } = createTestRepository();
    await putRaw(db, table, [{ id: base().id }]);
    expect((await importOne(repository, base())).kinds[kind]).toEqual(kindSummary(0, 1));
    expect(await db[table].get(base().id)).toEqual(base());
  });
});

describe("merging daily results", () => {
  // Results are history, not edits: when both sides have the same date, the one finished first is kept.
  const [base] = DAILY_FROM_4_0;
  const at = (completedAt: string, outcome = "solved") => ({ ...base, completedAt, updatedAt: completedAt, outcome });
  const importOne = (repository: ReturnType<typeof createTestRepository>["repository"], record: object) =>
    repository.importBackup({ investigations: [], study: { daily: [record] } }, "merge");

  it("adds a date that isn't stored", async () => {
    const { db, repository } = createTestRepository();
    expect((await importOne(repository, base)).kinds.daily).toEqual(kindSummary(1));
    expect(await db.dailyResults.get(base.id)).toEqual(base);
  });

  it("keeps the stored result when the backup's was finished later, even though it's newer", async () => {
    const { db, repository } = createTestRepository();
    await putRaw(db, "dailyResults", [base]);
    expect((await importOne(repository, at("2026-12-01T18:00:00.000Z", "revealed"))).kinds.daily).toEqual(kindSummary(0, 0, 1));
    expect(await db.dailyResults.get(base.id)).toEqual(base);
  });

  it("takes the backup's result when it was finished first", async () => {
    const { db, repository } = createTestRepository();
    await putRaw(db, "dailyResults", [base]);
    const earlier = at("2026-12-01T15:01:00.000Z", "revealed");
    expect((await importOne(repository, earlier)).kinds.daily).toEqual(kindSummary(0, 1));
    expect(await db.dailyResults.get(base.id)).toEqual(earlier);
  });
});

describe("replace", () => {
  it("deletes every record in every table, damaged ones included, then writes the backup's", async () => {
    const { db, repository } = createTestRepository();
    await repository.save(richInvestigation("old"), null);
    await seedStudy(db);
    await putRaw(db, "discoveries", [{ id: "damaged" }]);
    const incoming = { investigations: [richInvestigation("new")], study: { explorations: [studyFixture().explorations[1]] } };

    const summary = await repository.importBackup(incoming, "replace");
    expect(summary.kinds).toEqual({
      investigations: kindSummary(1, 0, 0, 1),
      progress: kindSummary(0, 0, 0, 1),
      discoveries: kindSummary(0, 0, 0, 2),
      personalConnections: kindSummary(0, 0, 0, 1),
      explorations: kindSummary(1, 0, 0, 2),
      journal: kindSummary(0, 0, 0, 2),
      daily: kindSummary(0, 0, 0, 2),
    });
    const after = await contents(db);
    expect(after.investigations.map((record) => (record as { id: string }).id)).toEqual(["new"]);
    expect(after.explorations).toEqual([studyFixture().explorations[1]]);
    expect([after.studyProgress, after.discoveries, after.personalConnections, after.journal, after.dailyResults]).toEqual([[], [], [], [], []]);
  });

  it("stamps imported records with the format this version writes", async () => {
    const { db, repository } = createTestRepository();
    const unstamped = studyFixture().discoveries.map((card) => ({ ...card, dataVersion: undefined }));
    await repository.importBackup({ investigations: [], study: { discoveries: unstamped } }, "replace");
    expect((await db.discoveries.toArray())[0]).toMatchObject({ dataVersion: STUDY_DATA_VERSION });
  });
});

describe("previews", () => {
  it("report exactly what the import then does, per kind, without changing anything", async () => {
    const { db, repository } = createTestRepository();
    await repository.save(richInvestigation("a", { updatedAt: "2026-01-01T00:00:00.000Z" }), null);
    await seedStudy(db);
    const before = await contents(db);
    const backup = parsed(BACKUP_FROM_2_0);

    const merge = await repository.previewBackup(backup, "merge");
    const replace = await repository.previewBackup(backup, "replace");
    expect(merge.kinds).toEqual({
      investigations: kindSummary(1),
      progress: kindSummary(0, 0, 1),
      discoveries: kindSummary(0, 0, 1),
      personalConnections: kindSummary(0, 0, 1),
      explorations: kindSummary(0, 0, 2),
      journal: kindSummary(),
      daily: kindSummary(),
    });
    expect(replace.total).toEqual(kindSummary(6, 0, 0, 10));
    expect(await contents(db)).toEqual(before);
    expect(await repository.importBackup(backup, "merge")).toEqual(merge);
  });

  it("count journal entries in both modes", async () => {
    const { db, repository } = createTestRepository();
    await seedStudy(db);
    const [kept, edited] = studyFixture().journal;
    await putRaw(db, "journal", [{ ...kept, id: "only-on-this-device" }]);
    const backup = parsed(BACKUP_FROM_3_0);
    backup.study.journal = [kept, { ...edited, text: "Written later", updatedAt: "2026-10-28T00:00:00.000Z" }, { ...kept, id: "new-entry" }];

    const merge = await repository.previewBackup(backup, "merge");
    const replace = await repository.previewBackup(backup, "replace");
    expect(merge.kinds.journal).toEqual(kindSummary(1, 1, 1));
    expect(replace.kinds.journal).toEqual(kindSummary(3, 0, 0, 3));
    expect(await repository.importBackup(backup, "merge")).toEqual(merge);
    expect((await db.journal.get(edited.id))?.text).toBe("Written later");
    expect(await db.journal.count()).toBe(4);
  });
});

describe("atomic imports", () => {
  describe.each(["merge", "replace"] as const)("%s", (mode) => {
    it.each(ALL_TABLES)("changes nothing when writing %s fails partway", async (failing) => {
      const { db, repository } = createTestRepository();
      await repository.save(richInvestigation("keep-me"), null);
      const kept = studyFixture();
      kept.discoveries = kept.discoveries.map((card) => ({ ...card, id: "kept-card" }));
      kept.progress = kept.progress.map((record) => ({ ...record, id: "kept-progress", discoveryId: "kept-card" }));
      kept.personalConnections = kept.personalConnections.map((record) => ({ ...record, id: "kept-connection" }));
      kept.explorations = kept.explorations.map((record) => ({ ...record, id: `kept-${record.id}` }));
      kept.journal = kept.journal.map((record) => ({ ...record, id: `kept-${record.id}` }));
      kept.daily = kept.daily.map((record) => ({ ...record, id: "2026-11-01", date: "2026-11-01" }));
      await seedStudy(db, kept);
      const before = await contents(db);

      // Tables are written in order, so a failure in a later one comes after earlier writes in the same transaction.
      vi.spyOn(db[failing], "bulkPut").mockRejectedValue(new DOMException("No space", "QuotaExceededError"));
      await expect(repository.importBackup(parsed(BACKUP_FROM_4_0), mode)).rejects.toMatchObject({ kind: "quota" });
      vi.restoreAllMocks();
      expect(await contents(db)).toEqual(before);
    });
  });

  it("rejects the whole import if any study record is invalid, without changing anything", async () => {
    const { db, repository } = createTestRepository();
    await repository.save(richInvestigation("keep-me"), null);
    await seedStudy(db);
    const before = await contents(db);
    const invalid = { ...studyFixture().discoveries[0], id: "broken", title: "" };
    await expect(
      repository.importBackup({ investigations: [richInvestigation("ok")], study: { discoveries: [invalid] } }, "replace"),
    ).rejects.toMatchObject({ kind: "invalid-data" });
    expect(await contents(db)).toEqual(before);
  });

  it("refuses records stamped by a newer version, even when passed in directly", async () => {
    const { db, repository } = createTestRepository();
    await seedStudy(db);
    const before = await contents(db);
    const fromTheFuture = { ...studyFixture().progress[0], dataVersion: STUDY_DATA_VERSION + 1 };
    await expect(
      repository.importBackup({ investigations: [], study: { progress: [fromTheFuture] } }, "replace"),
    ).rejects.toMatchObject({ kind: "invalid-data", message: expect.stringContaining("newer version") });
    expect(await contents(db)).toEqual(before);
  });

  it("delete everything is all-or-nothing too", async () => {
    const { db, repository } = createTestRepository();
    await repository.save(richInvestigation("keep-me"), null);
    await seedStudy(db);
    const before = await contents(db);
    vi.spyOn(db.explorations, "clear").mockRejectedValue(new DOMException("Broken", "UnknownError"));
    await expect(repository.deleteEverything()).rejects.toMatchObject({ kind: "unavailable" });
    vi.restoreAllMocks();
    expect(await contents(db)).toEqual(before);
  });
});

describe("counting", () => {
  it("counts every stored record of each kind, readable or not", async () => {
    const { db, repository } = createTestRepository();
    await repository.save(richInvestigation("a"), null);
    await putRaw(db, "investigations", [{ id: "damaged" }]);
    await seedStudy(db);
    expect(await repository.countEverything()).toEqual({
      investigations: 2,
      progress: 1,
      discoveries: 1,
      personalConnections: 1,
      explorations: 2,
      journal: 2,
      daily: 2,
    });
  });
});

describe("Discovery Cards from a daily puzzle", () => {
  // As 3.x defines a card: the same schema, without the "daily" origin (and STUDY_DATA_VERSION 1).
  const discoveryCardSchemaIn3x = discoveryCardSchema.safeExtend({
    origin: discoveryCardSchema.shape.origin.safeExtend({ kind: z.enum(["investigation", "passage", "attribute", "connect"]) }),
  });
  const VERSION_IN_3X = 1;
  const dailyCard = () => ({
    ...structuredClone(STUDY_FROM_2_0.discoveries[0]),
    id: "daily-card",
    origin: { kind: "daily", contentId: "zacchaeus" },
  });

  it("are saved stamped 2, and other cards still 1", async () => {
    const { db } = createTestRepository();
    const study = createStudyRepository(db);
    await study.discoveries.put(dailyCard() as never);
    await study.discoveries.put(structuredClone(STUDY_FROM_2_0.discoveries[0]) as never);
    expect((await db.discoveries.get("daily-card"))?.dataVersion).toBe(2);
    expect((await db.discoveries.get(STUDY_FROM_2_0.discoveries[0].id))?.dataVersion).toBe(1);
    // 4.0 reads and edits them like any card.
    expect((await study.discoveries.list()).records).toHaveLength(2);
    await study.discoveries.put({ ...(await study.discoveries.get("daily-card"))!, notes: "Edited" });
  });

  it("are, to a 3.x tab, from a newer version: exported as stored and never overwritten, so a later restore keeps them", async () => {
    const { db } = createTestRepository();
    await createStudyRepository(db).discoveries.put(dailyCard() as never);
    const [stored] = await db.discoveries.toArray();
    // 3.x can't read the card…
    expect(discoveryCardSchemaIn3x.safeParse(stored).success).toBe(false);
    // …but sees it's from a newer version, so its export keeps it exactly (full-backup.ts) instead of
    // dropping it as damaged, and its merge never replaces it (planRecords).
    expect(describeStored(stored, false, VERSION_IN_3X)).toMatchObject({ readable: false, newer: true });
    const plan = planRecords([describeStored(stored, false, VERSION_IN_3X)], [{ ...stored, notes: "From 3.x", updatedAt: "2030-01-01T00:00:00.000Z" }], "merge");
    expect(plan).toMatchObject({ toWrite: [], kept: 1 });
    // And 4.0 restores that export with the card intact.
    const { repository } = createTestRepository();
    await repository.importBackup({ investigations: [], study: { discoveries: [stored] } }, "replace");
    expect((await repository.exportBackup(EXPORTED_AT)).backup.study.discoveries).toEqual([stored]);
  });
});

describe("4.4 records: puzzle packs and case files", () => {
  // As 4.3 defines them: explorations without the "puzzle-pack" and "case-file" kinds, cards without their origins.
  const explorationSchemaIn43 = explorationSchema.safeExtend({ kind: z.enum(["attribute", "passage", "connect"]) });
  const discoveryCardSchemaIn43 = discoveryCardSchema.safeExtend({
    origin: discoveryCardSchema.shape.origin.safeExtend({ kind: z.enum(["investigation", "passage", "attribute", "connect", "daily"]) }),
  });
  const VERSION_IN_43 = { explorations: 1, discoveries: 2 };
  const at = "2026-12-01T10:00:00.000Z";
  const pack = withSolvedPuzzle(undefined, "miracles-of-jesus", "lazarus", at);
  const caseFile = { ...newCaseExploration("why-parables", at), completedActivities: ["parables-ask"], activityStates: { "parables-ask": { attempts: 1, hintsShown: 0, revealed: false, completed: true } } };
  const caseCard = () => ({ ...structuredClone(STUDY_FROM_2_0.discoveries[0]), id: "case-card", origin: { kind: "case-file", contentId: "why-parables", contentVersion: 1 } });
  const packCard = () => ({ ...structuredClone(STUDY_FROM_2_0.discoveries[0]), id: "pack-card", origin: { kind: "pack-puzzle", contentId: "lazarus" } });

  it("are saved stamped 2 (explorations) and 3 (cards); other explorations and cards keep their stamps", async () => {
    const { db } = createTestRepository();
    const study = createStudyRepository(db);
    await study.explorations.put(pack);
    await study.explorations.put(caseFile as never);
    await study.explorations.put(structuredClone(STUDY_FROM_2_0.explorations[0]) as never);
    await study.discoveries.put(caseCard() as never);
    await study.discoveries.put(packCard() as never);
    expect((await db.explorations.get(pack.id))?.dataVersion).toBe(2);
    expect((await db.explorations.get(caseFile.id))?.dataVersion).toBe(2);
    expect((await db.explorations.get(STUDY_FROM_2_0.explorations[0].id))?.dataVersion).toBe(1);
    expect((await db.discoveries.get("case-card"))?.dataVersion).toBe(3);
    expect((await db.discoveries.get("pack-card"))?.dataVersion).toBe(3);
    // A case file's activity states survive a read and a save (the loose schema keeps them).
    const read = (await study.explorations.get(caseFile.id))!;
    expect((read as { activityStates?: unknown }).activityStates).toEqual(caseFile.activityStates);
    await study.explorations.put({ ...read, updatedAt: "2026-12-02T10:00:00.000Z" });
    expect(((await db.explorations.get(caseFile.id)) as { activityStates?: unknown }).activityStates).toEqual(caseFile.activityStates);
  });

  it("are, to a 4.3 tab, from a newer version: exported as stored and never overwritten", async () => {
    const { db } = createTestRepository();
    const study = createStudyRepository(db);
    await study.explorations.put(pack);
    await study.discoveries.put(caseCard() as never);
    const [storedPack] = await db.explorations.toArray();
    const [storedCard] = await db.discoveries.toArray();
    expect(explorationSchemaIn43.safeParse(storedPack).success).toBe(false);
    expect(discoveryCardSchemaIn43.safeParse(storedCard).success).toBe(false);
    expect(describeStored(storedPack, false, VERSION_IN_43.explorations)).toMatchObject({ readable: false, newer: true });
    // Cards are stamped 3, newer than the 2 that 4.0–4.3 read, so they aren't mistaken for damaged ones.
    expect(describeStored(storedCard, false, VERSION_IN_43.discoveries)).toMatchObject({ readable: false, newer: true });
    const plan = planRecords([describeStored(storedPack, false, VERSION_IN_43.explorations)], [{ ...storedPack, updatedAt: "2030-01-01T00:00:00.000Z" }], "merge");
    expect(plan).toMatchObject({ toWrite: [], kept: 1 });
  });

  it("are kept by a 4.3-style export (readable or newer), so a Replace restore from it loses nothing", async () => {
    const { db } = createTestRepository();
    const study = createStudyRepository(db);
    await study.explorations.put(pack);
    await study.explorations.put(caseFile as never);
    await study.discoveries.put(caseCard() as never);
    await study.discoveries.put(packCard() as never);
    await study.discoveries.put(structuredClone(STUDY_FROM_2_0.discoveries[0]) as never);
    // What full-backup.ts's export does, with 4.3's schemas and current record formats.
    const export43 = async (table: "explorations" | "discoveries", schema: z.ZodType, current: number) =>
      (await db[table].toArray()).map((record) => describeStored(record, schema.safeParse(record).success, current)).filter((entry) => entry.readable || entry.newer).map((entry) => entry.record);
    const explorations = await export43("explorations", explorationSchemaIn43, VERSION_IN_43.explorations);
    const discoveries = await export43("discoveries", discoveryCardSchemaIn43, VERSION_IN_43.discoveries);
    expect(explorations.map((record) => (record as { id: string }).id).sort()).toEqual(["case-file:why-parables", "puzzle-pack:miracles-of-jesus"]);
    expect(discoveries.map((record) => (record as { id: string }).id).sort()).toEqual(["case-card", STUDY_FROM_2_0.discoveries[0].id, "pack-card"].sort());
    // And 4.4 restores that export with every record intact.
    const { repository } = createTestRepository();
    await repository.importBackup({ investigations: [], study: { explorations, discoveries } }, "replace");
    const back = (await repository.exportBackup(EXPORTED_AT)).backup.study;
    expect(back.discoveries).toHaveLength(3);
    expect(back.explorations).toHaveLength(2);
  });

  it("round-trip through a backup, and a 4.3 backup (format 5) still imports with none of them", async () => {
    const { repository } = createTestRepository();
    await repository.importBackup({ investigations: [], study: { explorations: [pack, caseFile], discoveries: [caseCard(), packCard()] } }, "replace");
    const { backup } = await repository.exportBackup(EXPORTED_AT);
    expect(backup.version).toBe(5);
    expect(backup.study.explorations.map((record) => [record.id, record.dataVersion]).sort()).toEqual([
      ["case-file:why-parables", 2],
      ["puzzle-pack:miracles-of-jesus", 2],
    ]);
    const round = parseBackup(serializeBackup(backup));
    expect(round.ok && round.backup.study.explorations).toHaveLength(2);
    expect(round.ok && round.backup.study.discoveries).toHaveLength(2);

    const fresh = createTestRepository().repository;
    const from43 = parseBackup(BACKUP_FROM_4_0);
    if (!from43.ok) throw new Error(from43.error.message);
    await fresh.importBackup(from43.backup, "replace");
    const exported = (await fresh.exportBackup(EXPORTED_AT)).backup.study.explorations;
    expect(exported.every((record) => record.kind !== "puzzle-pack" && record.kind !== "case-file")).toBe(true);
  });
});

describe("safety copies of unsaved research edits", () => {
  const withCopy = () => {
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: richInvestigation("inv-1"), basedOn: null });
    store.setItem("gospel-labs:preferences", "{}");
    return store;
  };

  it("are cleared by Delete everything, so deleted research can't come back from one", async () => {
    const { db, repository } = createTestRepository();
    await repository.save(richInvestigation("inv-1"), null);
    const store = withCopy();
    await deleteEverything(db, { store });
    expect(unsavedCopyIds(store)).toEqual([]);
    expect(store.getItem("gospel-labs:preferences")).toBe("{}");
  });

  it("are cleared by Replace, and kept by Merge", async () => {
    const { db } = createTestRepository();
    const merged = withCopy();
    await importBackup(db, { investigations: [], study: {} }, "merge", { store: merged });
    expect(unsavedCopyIds(merged)).toEqual(["inv-1"]);
    const replaced = withCopy();
    await importBackup(db, { investigations: [], study: {} }, "replace", { store: replaced });
    expect(unsavedCopyIds(replaced)).toEqual([]);
  });
});
