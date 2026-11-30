"use client";

/**
 * The case files, as slips on the case board: each one's question, how many passages, about how long, and (once
 * the device's progress has loaded) whether it's started or finished. Never a score.
 */
import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { caseExplorationId, caseProgress } from "@/domain/study/case-files";
import type { CaseFile } from "@/domain/study/content-schema";
import { caseFileHref } from "@/lib/routes";
import { useExplorations } from "@/persistence/study-hooks";

export interface CaseFileSummary {
  id: string;
  title: string;
  question: string;
  hook: string;
  passages: number;
  minutes: number;
  /** Just what caseProgress reads. */
  shape: Pick<CaseFile, "evidence" | "connect" | "conclusion">;
}

export function CaseFileList({ cases }: { cases: readonly CaseFileSummary[] }) {
  const explorations = useExplorations("case-file");
  const records = explorations.status === "ready" ? explorations.value : [];
  return (
    <ol className="flex flex-col gap-3 rounded-xl bg-surface-sunken p-3 sm:p-4">
      {cases.map((item, index) => {
        const record = records.find((exploration) => exploration.id === caseExplorationId(item.id));
        const progress = record ? caseProgress(item.shape, record) : null;
        const state = progress?.concluded ? "Finished" : progress && (progress.marked.length > 0 || progress.connected) ? "Started" : null;
        return (
          <li key={item.id}>
            <Link href={caseFileHref(item.id)} className="group flex items-start gap-4 rounded-xl border border-line bg-surface p-4 hover:bg-surface-raised sm:p-5">
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="scripture-caps text-muted">
                  Case file {index + 1} · {item.passages} passages · About {item.minutes} min
                </span>
                <span className="font-serif text-xl leading-snug font-medium text-fg">{item.question}</span>
                <span className="text-sm leading-relaxed text-muted">{item.hook}</span>
                {state && (
                  <span className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted">
                    {state === "Finished" && <Check aria-hidden className="size-4 text-green" />}
                    {state}
                  </span>
                )}
              </span>
              <ChevronRight aria-hidden className="mt-1 size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
