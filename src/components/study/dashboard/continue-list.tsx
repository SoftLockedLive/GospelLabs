import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArtImage } from "@/components/ui/art-image";
import { ProgressPath, pathFromCounts } from "@/components/ui/progress-path";
import { studyPosition } from "@/domain/study/suggestions";
import type { StudyProgress } from "@/domain/study/user-data";
import { resumeInvestigationHref } from "@/lib/routes";
import { relativeDay } from "./time";
import type { InvestigationSummary } from "./types";

interface ContinueListProps {
  items: readonly { investigation: InvestigationSummary; progress: StudyProgress }[];
  now: Date | null;
}

const rowClasses =
  "group relative flex items-center gap-4 rounded-lg py-3 transition-colors has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent";

/** Other investigations in progress: a plain list with hairlines. */
export function ContinueList({ items, now }: ContinueListProps) {
  return (
    <ul className="flex flex-col divide-y divide-line border-y border-line">
      {items.map(({ investigation, progress }, index) => {
        const position = studyPosition(progress, investigation);
        return (
          <li key={investigation.id} className="motion-reveal" style={{ "--motion-index": index } as CSSProperties}>
            <article className={rowClasses}>
              <ArtImage use={investigation.id} ratio="square" decorative sizes="4rem" className="size-16 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <h3 className="text-[1.0625rem] leading-snug font-bold text-fg">
                  <Link href={resumeInvestigationHref(investigation.id)} className="outline-none after:absolute after:inset-0 after:rounded-lg group-hover:underline group-hover:underline-offset-4">
                    {investigation.title}
                  </Link>
                </h3>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
                  <span>{position.inBranch ? "In a side question" : `Step ${position.step} of ${position.total}`}</span>
                  <span aria-hidden>·</span>
                  <span>{progress.length === "deep" ? "Deep study" : "Quick study"}</span>
                  {now && (
                    <>
                      <span aria-hidden>·</span>
                      <span>Studied {relativeDay(progress.updatedAt, now)}</span>
                    </>
                  )}
                </p>
                <ProgressPath
                  size="sm"
                  steps={pathFromCounts(position.total, Math.max(position.step - 1, 0))}
                  label={`Step ${position.step} of ${position.total}`}
                  className="mt-2 max-w-48"
                />
              </div>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
            </article>
          </li>
        );
      })}
    </ul>
  );
}
