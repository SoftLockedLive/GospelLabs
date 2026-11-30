import { describe, expect, it } from "vitest";
import { investigationReducer } from "@/domain/investigation-reducer";
import { richInvestigation, T2 } from "@/domain/test-fixtures";
import { memoryStore, putUnsavedCopy } from "./test-utils";
import { clearUnsavedCopies, dropUnsavedCopy, readUnsavedCopy, unsavedCopyIds } from "./unsaved-copy";

const edited = investigationReducer(richInvestigation("inv-1"), {
  type: "setText",
  field: "analysisNotes",
  value: "Typed just before closing",
  now: "2026-10-21T09:00:00.000Z",
});

describe("the safety copy", () => {
  it("reads back and drops a copy", () => {
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: edited, basedOn: T2 });
    expect(readUnsavedCopy("inv-1", store)).toEqual({ investigation: edited, basedOn: T2, keptAt: expect.any(String) });
    dropUnsavedCopy("inv-1", store);
    expect(readUnsavedCopy("inv-1", store)).toBeNull();
  });

  it("discards copies that are damaged or don't validate", () => {
    const store = memoryStore();
    store.setItem("gospel-labs:unsaved:inv-1", "{not json");
    expect(readUnsavedCopy("inv-1", store)).toBeNull();
    store.setItem("gospel-labs:unsaved:inv-1", JSON.stringify({ investigation: { id: "inv-1" }, basedOn: T2 }));
    expect(readUnsavedCopy("inv-1", store)).toBeNull();
    expect(store.items.size).toBe(0);
  });

  it("does nothing, rather than failing, without storage", () => {
    expect(() => clearUnsavedCopies(null)).not.toThrow();
    expect(readUnsavedCopy("inv-1", null)).toBeNull();
  });
});

describe("clearUnsavedCopies", () => {
  it("removes every safety copy and nothing else", () => {
    const store = memoryStore();
    putUnsavedCopy(store, { investigation: edited, basedOn: T2 });
    putUnsavedCopy(store, { investigation: { ...edited, id: "inv-2" }, basedOn: null });
    store.setItem("gospel-labs:preferences", "{}");
    expect(unsavedCopyIds(store).sort()).toEqual(["inv-1", "inv-2"]);
    clearUnsavedCopies(store);
    expect(unsavedCopyIds(store)).toEqual([]);
    expect(store.getItem("gospel-labs:preferences")).toBe("{}");
  });
});
