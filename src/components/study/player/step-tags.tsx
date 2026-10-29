"use client";

/**
 * The method of learning a step practices, when it's tagged (Elder
 * Corbridge's four methods), whose description opens in place. A step's
 * phase (Question → Evidence → Discovery → Understanding) isn't shown: it's
 * how the investigation is built, not something a learner needs to read.
 *
 * Shown from `sm` up only: on a phone a step opens with just its title, intro,
 * and activity, so the question is the first thing in view rather than labels
 * around it.
 */
import { Info } from "lucide-react";
import { useId, useState } from "react";
import { LEARNING_METHOD_DESCRIPTIONS, LEARNING_METHOD_LABELS, type LearningMethod } from "@/domain/study/vocabulary";
import { cn } from "@/lib/cn";

export function StepTags({ method }: { method?: LearningMethod }) {
  const [open, setOpen] = useState(false);
  const descriptionId = useId();
  if (!method) return null;
  return (
    <div className="hidden flex-col items-center gap-2 sm:flex">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={descriptionId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
          open ? "border-line-strong bg-surface-raised text-fg" : "border-line text-muted hover:border-line-strong hover:text-fg",
        )}
      >
        <span className="sr-only">Method of learning: </span>
        {LEARNING_METHOD_LABELS[method]}
        <Info aria-hidden className="size-3.5" />
      </button>
      {open && (
        <p id={descriptionId} className="motion-reveal max-w-xl text-center text-sm leading-relaxed text-muted">
          {LEARNING_METHOD_DESCRIPTIONS[method]} One of the methods of learning Elder Lawrence E. Corbridge described, which all begin with a
          question.
        </p>
      )}
    </div>
  );
}
