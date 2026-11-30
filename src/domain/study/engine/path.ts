/**
 * The shape of an investigation as the learner walks it: the main path, where
 * branches are offered, and which
 * activity a step uses at a difficulty. Pure helpers shared by the reducer,
 * the player, and the Discovery Card builder.
 */
import { resolveActivity } from "../content-registry";
import type { Activity, Branch, Step, StudyInvestigation } from "../content-schema";
import { stepKey, type StepState, type StudyPosition, type StudyProgress } from "../user-data";
import type { Difficulty } from "../vocabulary";

/** A step on the main path (no branchId) or inside a side branch. Same shape as StudyProgress.position. */
export type StepRef = StudyPosition;

export const refKey = (ref: StepRef) => stepKey(ref.stepId, ref.branchId);

export const sameRef = (a: StepRef, b: StepRef) => a.stepId === b.stepId && a.branchId === b.branchId;

/** The main path: every step, in order. Since 4.3 each investigation has one path of about 15 minutes. */
export const mainPath = (investigation: StudyInvestigation): Step[] => investigation.steps;

export const findBranch = (investigation: StudyInvestigation, branchId: string): Branch | undefined =>
  investigation.branches.find((branch) => branch.id === branchId);

export function findStep(investigation: StudyInvestigation, ref: StepRef): Step | undefined {
  const steps = ref.branchId ? findBranch(investigation, ref.branchId)?.steps : investigation.steps;
  return steps?.find((step) => step.id === ref.stepId);
}

/** The steps the learner moves through at `ref`: its branch's steps, or the main path. */
export function stepsAround(investigation: StudyInvestigation, branchId?: string): Step[] {
  return branchId ? (findBranch(investigation, branchId)?.steps ?? []) : mainPath(investigation);
}

export const stepStateAt = (progress: StudyProgress, ref: StepRef): StepState | undefined => progress.steps[refKey(ref)];

/** Finished for progression: completed (worked out or revealed) or skipped with "Continue anyway". */
export const isStepDone = (state: StepState | undefined) => !!state && (state.status === "complete" || state.skipped);

/** The difficulty a step is worked at: the one recorded for it, else the session's. */
export const stepDifficulty = (progress: StudyProgress, ref: StepRef): Difficulty => stepStateAt(progress, ref)?.difficulty ?? progress.difficulty;

/** The activity a step shows for this learner, and the difficulty it actually belongs to. */
export function activityAt(investigation: StudyInvestigation, progress: StudyProgress, ref: StepRef): { activity: Activity; difficulty: Difficulty } | undefined {
  const step = findStep(investigation, ref);
  return step ? resolveActivity(step, stepDifficulty(progress, ref)) : undefined;
}

/** Side questions offered at a step, if the learner wants them (Settings › Study). */
export function branchesOffered(investigation: StudyInvestigation, step: Step, options: { offerBranches: boolean }): Branch[] {
  if (!options.offerBranches) return [];
  return step.branchIds.map((id) => findBranch(investigation, id)).filter((branch): branch is Branch => !!branch);
}

/** Where saved progress on a step taken off the path picks up: the nearest earlier step still on it. */
export const resumeStepId = (investigation: Pick<StudyInvestigation, "retiredSteps">, stepId: string | undefined) =>
  investigation.retiredSteps.find((retired) => retired.id === stepId)?.resumeAt;

/**
 * The main-path step the learner is on, or will return to from a branch. A step taken off the path stands at the
 * step it resumes at; an unknown one at the first step.
 */
export function mainPathIndex(investigation: StudyInvestigation, progress: StudyProgress): number {
  const path = mainPath(investigation);
  const stepId = progress.position.branchId ? progress.returnTo : progress.position.stepId;
  const direct = path.findIndex((step) => step.id === stepId);
  if (direct >= 0) return direct;
  const resume = resumeStepId(investigation, stepId);
  return Math.max(path.findIndex((step) => step.id === resume), 0);
}
