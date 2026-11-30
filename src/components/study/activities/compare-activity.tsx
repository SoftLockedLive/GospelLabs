"use client";

/**
 * Compare Perspectives: one radio group per perspective with the three
 * verdicts, as a plain list: statements between hairlines, verdicts as plain
 * radio rows (no box inside a box). A perspective's rationale appears once it
 * is judged correctly, and for every perspective once the activity is finished.
 */
import { useId } from "react";
import type { CompareResponse } from "@/domain/study/activities";
import type { ActivityOf } from "@/domain/study/content-schema";
import { VERDICT_LABELS, VERDICTS, type Verdict } from "@/domain/study/vocabulary";
import { cn } from "@/lib/cn";
import { WhyLabel } from "../shared/provenance";
import { feedbackFor, markFor, type BodyProps } from "./body";
import { ItemFeedbackText, MarkIcon } from "./marks";

type Props = BodyProps<ActivityOf<"compare">, CompareResponse>;

export function CompareActivity(props: Props) {
  const { activity, response, onChange, finished } = props;
  const baseId = useId();
  const readOnly = !!finished;

  return (
    <ol className="flex flex-col divide-y divide-line border-y border-line">
      {activity.perspectives.map((perspective, index) => {
        const unchanged = (checked: CompareResponse) => checked.verdicts[perspective.id] === response.verdicts[perspective.id];
        const mark = markFor(props, perspective.id, unchanged);
        const feedback = feedbackFor(props, perspective.id, unchanged);
        const chosen = response.verdicts[perspective.id];
        const legendId = `${baseId}-${perspective.id}`;
        return (
          <li key={perspective.id} className="py-4">
            <fieldset aria-labelledby={legendId} className="min-w-0">
              <div id={legendId} className="flex items-start gap-3">
                <span aria-hidden className="mt-0.5 font-semibold tabular-nums text-muted">
                  {`${index + 1}.`}
                </span>
                <div className="min-w-0 flex-1">
                  {perspective.voice && <p className="kicker text-muted">{perspective.voice}</p>}
                  <p className="mt-0.5 text-base leading-relaxed text-fg">{perspective.text}</p>
                </div>
                <MarkIcon mark={mark} finished={finished} className="mt-0.5" />
              </div>
              <div className="mt-1 flex flex-col pl-6">
                {VERDICTS.map((verdict: Verdict) => {
                  const selected = chosen === verdict;
                  return (
                    <label
                      key={verdict}
                      className={cn(
                        "-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-base leading-snug transition-colors",
                        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-accent",
                        selected ? "font-semibold text-fg" : "text-muted hover:bg-surface-raised hover:text-fg",
                        readOnly && "cursor-default",
                      )}
                    >
                      <input
                        type="radio"
                        name={legendId}
                        value={verdict}
                        checked={selected}
                        onChange={() => !readOnly && onChange({ verdicts: { ...response.verdicts, [perspective.id]: verdict } })}
                        className="size-[1.125rem] shrink-0 accent-[var(--accent)] focus-visible:outline-none"
                      />
                      {VERDICT_LABELS[verdict]}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <ItemFeedbackText message={feedback} />
            {(finished || mark === "correct") && (
              <div className="motion-reveal mt-2 border-l-2 border-line-strong pl-3 ml-6">
                <WhyLabel />
                <p className="mt-1 text-sm leading-relaxed text-muted">{perspective.rationale}</p>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
