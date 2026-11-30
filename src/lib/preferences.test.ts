import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, PREFERENCES_STORAGE_KEY, parsePreferences, readPreferences, updatePreferences } from "./preferences";

describe("preferences", () => {
  it("start new learners at Easy, and fall back to it when the stored level can't be read", () => {
    expect(DEFAULT_PREFERENCES.difficulty).toBe("easy");
    expect(parsePreferences({ difficulty: "impossible" })).toMatchObject({ difficulty: "easy" });
    expect(parsePreferences({ difficulty: "hard" }).difficulty).toBe("hard");
  });
});

describe("display name", () => {
  it("is optional, and dropped when it isn't a short string", () => {
    expect(DEFAULT_PREFERENCES.displayName).toBeUndefined();
    expect(parsePreferences({ displayName: "Sam" }).displayName).toBe("Sam");
    expect(parsePreferences({ displayName: "x".repeat(31), difficulty: "hard" })).toMatchObject({ displayName: undefined, difficulty: "hard" });
    expect(parsePreferences({ displayName: 3 }).displayName).toBeUndefined();
  });
});

describe("updatePreferences", () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    const localStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    Object.assign(globalThis, { window: { localStorage, dispatchEvent: () => true } });
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("stores only what was changed, so untouched defaults aren't saved as choices", () => {
    updatePreferences({ lastMapVisit: "2026-10-26T21:00:00.000Z" });
    expect(JSON.parse(store.get(PREFERENCES_STORAGE_KEY)!)).toEqual({ lastMapVisit: "2026-10-26T21:00:00.000Z" });
    updatePreferences({ difficulty: "hard" });
    expect(JSON.parse(store.get(PREFERENCES_STORAGE_KEY)!)).toEqual({ lastMapVisit: "2026-10-26T21:00:00.000Z", difficulty: "hard" });
    expect(readPreferences()).toMatchObject({ difficulty: "hard", motion: "system" });
  });

  it("keeps earlier choices when changing another", () => {
    store.set(PREFERENCES_STORAGE_KEY, JSON.stringify({ motion: "off", difficulty: "medium" }));
    updatePreferences((current) => ({ activity: { ...current.activity, offerBranches: false } }));
    expect(JSON.parse(store.get(PREFERENCES_STORAGE_KEY)!)).toEqual({
      motion: "off",
      difficulty: "medium",
      activity: { offerBranches: false, showReflections: true, suggestDifficulty: true },
    });
  });

  it("ignores the study length stored before 4.3, and drops it on the next change", () => {
    store.set(PREFERENCES_STORAGE_KEY, JSON.stringify({ motion: "off", studyLength: "deep" }));
    expect(readPreferences()).not.toHaveProperty("studyLength");
    expect(readPreferences().motion).toBe("off");
    updatePreferences({ difficulty: "hard" });
    expect(JSON.parse(store.get(PREFERENCES_STORAGE_KEY)!)).toEqual({ motion: "off", difficulty: "hard" });
  });
});
