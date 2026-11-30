import { describe, expect, it } from "vitest";
import { investigationReducer } from "@/domain/investigation-reducer";
import { blankInvestigation, richInvestigation } from "@/domain/test-fixtures";
import { recoverUnsavedCopies } from "./recovery";
import { createTestRepository, memoryStore, putUnsavedCopy } from "./test-utils";
import { readUnsavedCopy } from "./unsaved-copy";

const note = (investigation = richInvestigation("inv-1"), value = "Recovered", now = "2026-10-21T09:00:00.000Z") =>
  investigationReducer(investigation, { type: "setText", field: "analysisNotes", value, now });

describe("recoverUnsavedCopies", () => {
  it("saves a copy that continues from the stored version, then removes it", async () => {
    const { repository } = createTestRepository();
    const stored = richInvestigation("inv-1");
    await repository.save(stored, null);
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: note(), basedOn: stored.updatedAt });

    await recoverUnsavedCopies(repository, { store });
    const loaded = await repository.get("inv-1");
    expect(loaded.status === "found" && loaded.investigation.analysisNotes).toBe("Recovered");
    expect(readUnsavedCopy("inv-1", store)).toBeNull();
  });

  it("recovers a new draft whose first save never finished", async () => {
    const { repository } = createTestRepository();
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: note(blankInvestigation(), "First words"), basedOn: null });
    await recoverUnsavedCopies(repository, { store });
    expect((await repository.get("inv-1")).status).toBe("found");
  });

  it("keeps both versions when another tab has saved since: the copy becomes a recovered project", async () => {
    const { repository } = createTestRepository();
    const stored = richInvestigation("inv-1");
    await repository.save(stored, null);
    const newer = note(stored, "Saved by another tab", "2026-10-21T09:00:01.000Z");
    await repository.save(newer, stored.updatedAt);
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: note(stored, "From the closed tab"), basedOn: stored.updatedAt });

    await recoverUnsavedCopies(repository, { store });
    const { investigations } = await repository.list();
    const byNotes = Object.fromEntries(investigations.map((i) => [i.analysisNotes, i]));
    expect(byNotes["Saved by another tab"]).toMatchObject({ id: "inv-1", title: stored.title });
    expect(byNotes["From the closed tab"]).toMatchObject({ title: `${stored.title} (recovered)` });
    expect(byNotes["From the closed tab"].id).not.toBe("inv-1");
    expect(investigations).toHaveLength(2);
    expect(readUnsavedCopy("inv-1", store)).toBeNull();
    expect(store.items.size).toBe(0);
  });

  it("recovers a copy whose project was deleted, or whose edit time matches but content differs", async () => {
    const { repository } = createTestRepository();
    const stored = richInvestigation("inv-1");
    await repository.save(stored, null);
    await repository.save(note(stored, "Saved elsewhere"), stored.updatedAt);
    const deleted = { ...richInvestigation("gone"), title: "" };
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: note(stored, "Different words, same moment"), basedOn: stored.updatedAt });
    putUnsavedCopy(store, { investigation: deleted, basedOn: deleted.updatedAt });

    await recoverUnsavedCopies(repository, { store });
    const titles = (await repository.list()).investigations.map((i) => i.title).sort();
    // An untitled project is named by its question.
    expect(titles).toEqual([stored.title, `${stored.title} (recovered)`, `${deleted.question} (recovered)`].sort());
    expect(store.items.size).toBe(0);
  });

  it("removes copies whose edits were saved after all", async () => {
    const { repository } = createTestRepository();
    const saved = note();
    await repository.save(saved, null);
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: saved, basedOn: null });
    await recoverUnsavedCopies(repository, { store });
    expect(readUnsavedCopy("inv-1", store)).toBeNull();
  });

  it("doesn't disturb a tab that is still saving the same edits", async () => {
    const { repository } = createTestRepository();
    const stored = richInvestigation("inv-1");
    await repository.save(stored, null);
    const edited = note(stored);
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: edited, basedOn: stored.updatedAt }); // the tab was only hidden
    await recoverUnsavedCopies(repository, { store }); // another tab recovers it first
    // The original tab's own save of the same edits then succeeds instead of conflicting.
    expect(await repository.save(edited, stored.updatedAt)).toEqual({ ok: true });
  });
});
