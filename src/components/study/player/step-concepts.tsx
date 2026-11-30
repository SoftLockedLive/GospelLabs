"use client";

/**
 * The concepts and words a step works with. Before the step is finished,
 * "Words in this step" (inside "More for this step") explains them from Gospel Labs' curated descriptions
 * (through the study assistant); afterwards they're listed with whether the
 * learner worked them out or saw them suggested.
 */
import { CircleCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BundledConcept } from "@/domain/study/engine/bundle";
import { ASSIST_SOURCE_NOTE, type StudyAssistant } from "@/lib/assist";
import { cn } from "@/lib/cn";
import { ProvenanceLabel } from "../shared/provenance";

export function WordsInStep({ concepts, assistant }: { concepts: readonly BundledConcept[]; assistant: StudyAssistant }) {
  const [explanations, setExplanations] = useState<Record<string, string>>({});

  // Explanations come from the study assistant, once per set of words (the step re-renders often).
  const key = concepts.map((concept) => concept.ref).join(" ");
  const requested = useRef<string | null>(null);
  useEffect(() => {
    if (requested.current === key) return;
    requested.current = key;
    Promise.all(concepts.map(async (concept) => [concept.ref, (await assistant.explainTerm(concept.label))?.text ?? concept.description] as const)).then(
      (entries) => setExplanations(Object.fromEntries(entries)),
      () => undefined,
    );
  }, [key, concepts, assistant]);

  if (concepts.length === 0) return null;
  return (
    <section aria-labelledby={headingId(concepts)}>
      <h4 id={headingId(concepts)} className="text-base font-semibold text-fg">
        Words in this step
      </h4>
      <dl className="mt-2 flex flex-col gap-3">
        {concepts.map((concept) => (
          <div key={concept.ref}>
            <dt className="text-sm font-semibold text-fg">{concept.label}</dt>
            <dd className="mt-0.5 text-sm leading-relaxed text-muted">{explanations[concept.ref] ?? concept.description}</dd>
          </div>
        ))}
      </dl>
      {/* The label already names Gospel Labs; only AI text needs saying so as well. */}
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
        <ProvenanceLabel provenance="suggested" />
        {assistant.kind === "ai" && (
          <>
            <span aria-hidden>·</span>
            {ASSIST_SOURCE_NOTE.ai}
          </>
        )}
      </p>
    </section>
  );
}

const headingId = (concepts: readonly BundledConcept[]) => `words-${concepts.map((c) => c.ref).join("-").replace(/[^a-z0-9-]/gi, "-")}`;

/** Concepts of a finished step, with provenance. */
export function StepConceptList({ concepts, demonstrated }: { concepts: readonly BundledConcept[]; demonstrated: boolean }) {
  if (concepts.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="kicker text-muted">Concepts</span>
        {demonstrated && <ProvenanceLabel provenance="demonstrated" />}
      </div>
      <ul className="flex flex-wrap gap-2">
        {concepts.map((concept) => (
          <li
            key={concept.ref}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
              demonstrated ? "border-green/35 bg-green-soft text-fg" : "border-line-strong text-muted",
            )}
          >
            {demonstrated && <CircleCheck aria-hidden className="size-3 text-green" />}
            {concept.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
