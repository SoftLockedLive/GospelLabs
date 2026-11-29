/**
 * "Keep going": one short related step after a puzzle, a Scripture Explorer
 * passage or a Connect with Christ session. The puzzle can name one
 * (`related`); otherwise the passage sharing the most of its concepts
 * (concepts.json ids, the same ones the Map and suggestions use) is offered.
 * Only published content is passed in, so a draft is never offered.
 */
import type { DailyPuzzle } from "./schema";

export interface StepSummary {
  kind: "passage" | "connect";
  id: string;
  title: string;
  /** "Luke 15:17–24" */
  reference: string;
  /** Passages: their themes' concept ids. */
  concepts?: readonly string[];
}

export function keepGoing(puzzle: Pick<DailyPuzzle, "related" | "concepts">, steps: readonly StepSummary[]): StepSummary | undefined {
  if (puzzle.related) {
    const named = steps.find((step) => step.kind === puzzle.related!.kind && step.id === puzzle.related!.id);
    if (named) return named;
  }
  const wanted = new Set(puzzle.concepts);
  let best: { step: StepSummary; shared: number } | undefined;
  for (const step of steps) {
    const shared = (step.concepts ?? []).filter((id) => wanted.has(id)).length;
    if (shared > 0 && (!best || shared > best.shared)) best = { step, shared };
  }
  return best?.step;
}
