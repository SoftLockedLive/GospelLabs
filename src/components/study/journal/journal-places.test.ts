import { describe, expect, it } from "vitest";
import { compileJournal } from "@/domain/study/journal";
import { studyProgressSchema } from "@/domain/study/user-data";
import { getInvestigation } from "@/lib/study-content";
import { journalPlacesData } from "./journal-places-data";
import { toJournalPlaces } from "./journal-places";

describe("Journal places", () => {
  it("keep the titles of steps taken off the path (4.3), so notes written there keep their heading", () => {
    const investigation = getInvestigation("again-and-again")!;
    const retired = investigation.retiredSteps.find((step) => step.id === "knowing-forgiven")!;
    expect(retired).toBeDefined();
    const now = "2026-11-20T10:00:00.000Z";
    // Saved by 4.2 in a deep study, with a note on the step 4.3 took off the path.
    const record = studyProgressSchema.parse({
      id: investigation.id,
      contentVersion: 1,
      startedAt: now,
      updatedAt: now,
      difficulty: "easy",
      length: "deep",
      position: { stepId: "knowing-forgiven" },
      steps: {
        "knowing-forgiven": { status: "started", difficulty: "easy", attempts: 0, hintsShown: 0, revealed: false, skipped: false, updatedAt: now, reflection: "Peace came slowly." },
      },
    });
    const [item] = compileJournal({ progress: [record], places: toJournalPlaces(journalPlacesData()) });
    expect(item).toMatchObject({ source: "reflection", text: "Peace came slowly." });
    expect(item.where).toContain(retired.title);
    expect(item.where).toContain(investigation.title);
  });
});
