"use client";

/**
 * Highlight: the passage is shown as flowing serif text in which every
 * phrase is a toggle. Phrases are inline elements with button semantics
 * (role="button", aria-pressed) rather than <button>s, because buttons can't
 * wrap across lines like the words of a verse. Enter and Space toggle them.
 */
import { Fragment, useState, type KeyboardEvent } from "react";
import type { HighlightResponse } from "@/domain/study/activities";
import { targetsRequired, toggleChunk } from "@/domain/study/activities/highlight";
import type { ActivityOf } from "@/domain/study/content-schema";
import { cn } from "@/lib/cn";
import { CitedText } from "../shared/cited-text";
import { SourceKindBadge } from "../shared/provenance";
import { SourceLink } from "../shared/source-card";
import { feedbackFor, markFor, type BodyProps } from "./body";

type Props = BodyProps<ActivityOf<"highlight">, HighlightResponse>;

export function HighlightActivity(props: Props) {
  const { activity, sources, response, onChange, finished } = props;
  const source = sources[activity.passage];
  const readOnly = !!finished;
  const selected = new Set(response.selected);
  const unchanged = (index: number) => (checked: HighlightResponse) => checked.selected.includes(index) === selected.has(index);
  const required = targetsRequired(activity);
  const wrongFeedback = response.selected.map((index) => feedbackFor(props, String(index), unchanged(index))).find(Boolean);

  // Group chunks by verse, keeping their indices.
  const verses: { number: number; chunks: { index: number; text: string }[] }[] = [];
  activity.chunks.forEach((chunk, index) => {
    const last = verses[verses.length - 1];
    if (last?.number === chunk.verse) last.chunks.push({ index, text: chunk.text });
    else verses.push({ number: chunk.verse, chunks: [{ index, text: chunk.text }] });
  });

  // The phrase boundaries (dotted underlines) show once the learner has tapped a phrase, and on a focused phrase
  // before that, so the verses first read as verses rather than a page of links.
  const [touched, setTouched] = useState(response.selected.length > 0 || !!props.checked);

  function toggle(index: number) {
    if (readOnly) return;
    setTouched(true);
    onChange(toggleChunk(response, index));
  }

  function onKeyDown(event: KeyboardEvent<HTMLSpanElement>, index: number) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggle(index);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* The prompt says which phrases to tap; after the first tap, dotted underlines show where each one starts and ends. */}
      {readOnly && <p className="text-base leading-relaxed text-muted">The phrases that answer the question are marked.</p>}

      {/* Set like the printed scriptures: the reference in spaced capitals, bold verse numbers, and the learner's
          choices marked as if with a highlighter. */}
      <figure className="flex flex-col gap-3">
        {source && (
          <figcaption className="flex flex-wrap items-center justify-between gap-2">
            <span className="scripture-caps text-muted">{source.label}</span>
            <SourceKindBadge kind={source.kind} />
          </figcaption>
        )}
        <div className="flex flex-col gap-3 font-serif text-[1.1875rem] leading-[2] text-fg sm:text-xl sm:leading-[2.05]">
          {verses.map((verse) => (
            <p key={`${verse.number}-${verse.chunks[0].index}`}>
              <b className="mr-1.5 text-[0.85em] font-bold">{verse.number}</b>
              {verse.chunks.map((chunk, i) => {
                const isSelected = selected.has(chunk.index);
                const mark = isSelected ? markFor(props, String(chunk.index), unchanged(chunk.index)) : undefined;
                const revealed = finished === "revealed";
                return (
                  <Fragment key={chunk.index}>
                    {i > 0 && " "}
                    <span
                      role="button"
                      tabIndex={readOnly ? -1 : 0}
                      aria-pressed={isSelected}
                      aria-disabled={readOnly || undefined}
                      onClick={() => toggle(chunk.index)}
                      onKeyDown={(event) => onKeyDown(event, chunk.index)}
                      className={cn(
                        "rounded-[3px] px-0.5 py-0.5 [box-decoration-break:clone] transition-colors [-webkit-box-decoration-break:clone]",
                        !readOnly && "cursor-pointer hover:bg-surface-raised",
                        // A faint dotted underline marks each tappable phrase, so its boundaries show on touch screens (no hover):
                        // on every phrase once one has been tapped, and before that only on the focused one.
                        !readOnly && !isSelected && "decoration-accent/45 decoration-dotted decoration-[1.5px] underline-offset-[6px]",
                        !readOnly && !isSelected && (touched ? "underline" : "focus-visible:underline"),
                        // Marked like a highlighter, with a solid underline too, so the choice doesn't rest on color alone.
                        isSelected && "bg-highlight text-highlight-fg underline decoration-highlight-line decoration-2 underline-offset-[6px]",
                        mark === "correct" && (revealed ? "bg-accent-soft decoration-accent" : "bg-green-soft decoration-green"),
                        mark === "incorrect" && "bg-danger-soft decoration-danger decoration-wavy",
                      )}
                    >
                      {chunk.text}
                      {mark === "incorrect" && <span className="sr-only"> (look again)</span>}
                      {mark === "correct" && <span className="sr-only"> ({revealed ? "answer" : "fits"})</span>}
                    </span>
                  </Fragment>
                );
              })}
            </p>
          ))}
        </div>
        {source && <SourceLink source={source} />}
      </figure>
      <p aria-live="polite" className="text-sm text-muted tabular-nums">
        {response.selected.length} marked{required > 1 && !readOnly ? ` · looking for ${required}` : ""}
      </p>
      {wrongFeedback && (
        <p className="motion-reveal text-sm leading-relaxed text-fg">
          <CitedText text={wrongFeedback} />
        </p>
      )}
    </div>
  );
}
