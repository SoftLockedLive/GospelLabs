import Link from "next/link";
import type { CSSProperties } from "react";
import { ArtImage } from "@/components/ui/art-image";
import type { Suggestion } from "@/domain/study/suggestions";
import { studyInvestigationHref } from "@/lib/routes";

/**
 * A suggested investigation: a row with a small square of its painting (4.5: rows at every size, since studies sit
 * below the puzzles on Home), a hairline card from `sm` up. The title is the link (so its accessible name is
 * short); the whole card is clickable through the link's stretched hit area.
 */
export function InvestigationCard({ suggestion, index = 0 }: { suggestion: Suggestion; index?: number }) {
  const { investigation } = suggestion;
  const steps = investigation.steps.length;
  return (
    <article
      style={{ "--motion-index": index } as CSSProperties}
      className="motion-reveal group relative flex gap-4 rounded-xl transition-colors has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent sm:border sm:border-line sm:bg-surface sm:p-3 sm:hover:border-line-strong"
    >
      <ArtImage
        use={investigation.id}
        ratio="square"
        decorative
        sizes="5rem"
        className="size-20 shrink-0 rounded-lg"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-[13px] font-semibold text-muted">{investigation.theme}</p>
        <h3 className="mt-0.5 text-[1.0625rem] leading-snug font-bold text-fg">
          <Link href={studyInvestigationHref(investigation.id)} className="outline-none after:absolute after:inset-0 after:rounded-xl group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
            {investigation.title}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 font-serif text-[0.9375rem] leading-relaxed text-muted italic">{investigation.question}</p>
        <p className="mt-1.5 text-[13px] text-muted">
          <span className="sr-only">Time: </span>About {investigation.estimatedMinutes} min
          <span aria-hidden className="mx-1.5">
            ·
          </span>
          <span className="sr-only">, </span>
          {steps} {steps === 1 ? "step" : "steps"}
        </p>
      </div>
    </article>
  );
}
