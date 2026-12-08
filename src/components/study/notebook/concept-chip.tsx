import { Check } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { mapHref } from "@/lib/routes";
import type { LabeledNode } from "@/domain/study/user-data";

interface ConceptChipProps {
  concept: LabeledNode & { demonstrated: boolean };
  /** Link to the concept on the Map. */
  linked?: boolean;
  className?: string;
}

/**
 * A concept from a card, written as a word rather than a pill (2026-12-07): a discovered one is ticked in green
 * and underlined; a suggested one is plain. The label says which is which where it matters.
 */
export function ConceptChip({ concept, linked = false, className }: ConceptChipProps) {
  const classes = cn(
    "inline-flex max-w-full items-center gap-1 text-sm font-semibold",
    concept.demonstrated ? "text-green" : "text-muted",
    className,
  );
  const content = (
    <>
      {concept.demonstrated && <Check aria-hidden strokeWidth={3} className="size-3.5 shrink-0" />}
      <span className="truncate">{concept.label}</span>
    </>
  );
  if (!linked) return <span className={classes}>{content}</span>;
  return (
    <Link
      href={mapHref(concept.ref)}
      className={cn(classes, "min-h-11 underline decoration-line-strong decoration-dotted underline-offset-4 transition-colors hover:text-fg sm:min-h-8")}
      aria-label={`${concept.label}: see on Map`}
    >
      {content}
    </Link>
  );
}
