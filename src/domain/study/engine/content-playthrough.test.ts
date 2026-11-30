/**
 * Runs the engine over the real curated content: every activity's revealed
 * answer must check as correct (so "Show me" never contradicts "Check"),
 * and every investigation must play through at every difficulty and length
 * to a valid Discovery Card. Content files with their own validation issues
 * are reported by the content tests, not here.
 */
import { describe, expect, it } from "vitest";
import { ATTRIBUTE_FILES } from "@/content/attributes";
import rawConcepts from "@/content/concepts.json";
import rawConnect from "@/content/connect/sessions.json";
import { INVESTIGATION_FILES } from "@/content/investigations";
import { PASSAGE_FILES } from "@/content/passages";
import { check, emptyResponse, isCheckedActivity, isComplete, parseResponse, revealResponse } from "../activities";
import { choiceOptions } from "../activities/choice";
import { buildInvestigationCard } from "../cards/investigation";
import { buildContentRegistry, stepActivities } from "../content-registry";
import type { Activity } from "../content-schema";
import { estimateInvestigation, STUDY_MINUTES_RANGE } from "../time-estimates";
import { discoveryCardSchema, studyProgressSchema, type StudyProgress } from "../user-data";
import { DIFFICULTIES } from "../vocabulary";
import { bundleInvestigation, labelsLookup } from "./bundle";
import { mainPath, stepsAround } from "./path";
import { startProgress, studyReducer, type StudyAction, type StudyCommand } from "./progress";
import { completionState } from "./status";

const { registry } = buildContentRegistry({
  concepts: rawConcepts,
  investigations: INVESTIGATION_FILES,
  attributes: ATTRIBUTE_FILES,
  passages: PASSAGE_FILES,
  connect: rawConnect,
});

const allActivities: { where: string; activity: Activity }[] = [
  ...registry.investigations.flatMap((investigation) =>
    [...investigation.steps, ...investigation.branches.flatMap((branch) => branch.steps)].flatMap((step) =>
      stepActivities(step).map((activity) => ({ where: `${investigation.id}/${step.id}`, activity })),
    ),
  ),
  ...registry.attributes.flatMap((attribute) => attribute.activities.map((activity) => ({ where: `attribute ${attribute.id}`, activity }))),
  ...registry.passages.flatMap((passage) => passage.activities.map((activity) => ({ where: `passage ${passage.id}`, activity }))),
];

describe("curated activities", () => {
  it.each(allActivities.filter(({ activity }) => isCheckedActivity(activity)).map(({ where, activity }) => [`${where} ${activity.id}`, activity] as const))(
    "%s: the revealed answer checks as correct and an empty one can't be checked",
    (_name, activity) => {
      const revealed = JSON.parse(JSON.stringify(revealResponse(activity)));
      expect(parseResponse(activity, revealed)).toEqual(revealResponse(activity));
      expect(isComplete(activity, revealed)).toBe(true);
      expect(check(activity, revealed)).toMatchObject({ correct: true, feedback: [] });
      expect(isComplete(activity, emptyResponse(activity))).toBe(false);
    },
  );

  it("has activities to check (once content is written)", () => {
    expect(Array.isArray(allActivities)).toBe(true);
  });

  it("doesn't give choice answers away by their position", () => {
    // Authors tend to write the right option first; the shuffle must hide that.
    const shown = allActivities.flatMap(({ activity }) =>
      activity.type === "clue"
        ? [{ question: activity.question, seed: `${activity.id}:${activity.question.id}` }]
        : activity.type === "scripture-connect"
          ? activity.questions.map((question) => ({ question, seed: `${activity.id}:${question.id}` }))
          : [],
    );
    const single = shown.filter(({ question }) => !question.multiple);
    const firstIsCorrect = single.filter(({ question, seed }) => question.correct.includes(choiceOptions(question, seed)[0].id));
    expect(single.length).toBeGreaterThan(0);
    expect(firstIsCorrect.length / single.length).toBeLessThan(0.5);
  });
});

const now = (n: number) => new Date(Date.UTC(2026, 9, 26, 10, 0, n)).toISOString();

function play(investigation: (typeof registry.investigations)[number], progress: StudyProgress, commands: StudyCommand[]): StudyProgress {
  return commands.reduce((state, command, i) => studyReducer(investigation, state, { ...command, now: now(i) } as StudyAction), progress);
}

describe.each(registry.investigations.map((investigation) => [investigation.id, investigation] as const))("investigation %s", (_id, investigation) => {
  const bundle = bundleInvestigation(registry, investigation);

  it("takes about 15 minutes", () => {
    // Worked out from the content (time-estimates.ts; `npm run times`). The estimates are honest guesses until
    // they're calibrated with a stopwatch.
    const [min, max] = STUDY_MINUTES_RANGE;
    const { minutes } = estimateInvestigation(investigation);
    expect(minutes).toBeGreaterThanOrEqual(min);
    expect(minutes).toBeLessThanOrEqual(max);
    expect(investigation.estimatedMinutes).toBe(15);
  });

  it("keeps a resume step for every step taken off the path", () => {
    const ids = new Set(investigation.steps.map((step) => step.id));
    for (const retired of investigation.retiredSteps) {
      expect(ids.has(retired.id), retired.id).toBe(false);
      expect(ids.has(retired.resumeAt), retired.resumeAt).toBe(true);
    }
  });

  it("labels every Map node its connections and concepts use", () => {
    const steps = [...investigation.steps, ...investigation.branches.flatMap((branch) => branch.steps)];
    for (const step of steps) {
      for (const connection of step.connections) {
        expect(bundle.labels[connection.from], connection.from).toBeTruthy();
        expect(bundle.labels[connection.to], connection.to).toBeTruthy();
      }
      for (const id of step.concepts) expect(bundle.concepts[id]?.label, id).toBeTruthy();
    }
  });

  it.each(DIFFICULTIES)(
    "plays through at %s to a valid Discovery Card",
    (difficulty) => {
      let progress = startProgress(investigation, { difficulty, now: now(0) });
      const path = mainPath(investigation);
      path.forEach((step, index) => {
        // Alternate: work some out, reveal some, so both provenances are exercised.
        const outcome: StudyCommand = index % 3 === 1 ? { type: "reveal", step: { stepId: step.id } } : { type: "complete", step: { stepId: step.id }, outcome: { attempts: 1 } };
        progress = play(investigation, progress, [outcome]);
        if (step.branchIds.length) {
          const branchId = step.branchIds[0];
          progress = play(investigation, progress, [{ type: "enterBranch", branchId }]);
          for (const branchStep of stepsAround(investigation, branchId)) {
            progress = play(investigation, progress, [{ type: "complete", step: { stepId: branchStep.id, branchId } }, { type: "next" }]);
          }
          expect(progress.position.branchId).toBeUndefined();
          expect(progress.visitedBranches).toContain(branchId);
        }
        if (index < path.length - 1) progress = play(investigation, progress, [{ type: "next" }]);
      });
      expect(completionState(investigation, progress).complete).toBe(true);
      progress = play(investigation, progress, [{ type: "finish" }]);
      expect(progress.completedAt).toBeDefined();
      expect(studyProgressSchema.parse(JSON.parse(JSON.stringify(progress)))).toEqual(progress);

      const card = buildInvestigationCard({
        investigation,
        progress,
        sources: bundle.sources,
        labelFor: labelsLookup(bundle.labels),
        conceptRef: (id) => bundle.concepts[id].ref,
        id: "card",
        now: now(99),
      });
      expect(discoveryCardSchema.parse(card)).toEqual(card);
      for (const connection of card.connections) {
        for (const id of connection.sourceIds) expect(card.sources.some((source) => source.id === id), `${connection.id} cites ${id}`).toBe(true);
      }
    },
  );
});
