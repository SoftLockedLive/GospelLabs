"use client";

import { useId } from "react";
import type { ConnectLane } from "@/domain/study/connect-helpers";
import type { ConnectSeries } from "@/domain/study/connect-series";
import { CONNECT_FORMAT_LABELS, CONNECT_FORMATS, type ConnectFormat } from "@/domain/study/content-schema";
import { cn } from "@/lib/cn";

/** "See Christ" → ["See", " Christ"], so phones can show the short word while the full name is still read aloud. */
function splitLabel(label: string): [string, string] {
  const space = label.indexOf(" ");
  return space < 0 ? [label, ""] : [label.slice(0, space), label.slice(space)];
}

interface FormatPickerProps {
  value: ConnectLane;
  /** Today's pick (the series in season, or today's format), marked "Today’s pick". */
  today: ConnectLane;
  onChange: (lane: ConnectLane) => void;
  /** Formats that have sessions. Others are left out. */
  available: readonly ConnectFormat[];
  /** A series in season (Christmas), offered first. */
  series?: Pick<ConnectSeries, "id" | "label" | "description">;
}

/**
 * The three ways to spend these minutes, as native radio buttons (arrow keys
 * move between them), with a series in season first. The moment itself says what each one is, so
 * there's no description line.
 */
export function FormatPicker({ value, today, onChange, available, series }: FormatPickerProps) {
  const name = useId();
  const choices: { lane: ConnectLane; label: string }[] = [
    ...(series ? [{ lane: series.id, label: series.label }] : []),
    ...CONNECT_FORMATS.filter((format) => available.includes(format)).map((format) => ({
      lane: format,
      label: CONNECT_FORMAT_LABELS[format],
    })),
  ];
  return (
    <fieldset className="mt-8 min-w-0">
      <legend className="sr-only">Choose a way to spend these minutes</legend>
      <div
        className="mx-auto grid max-w-md gap-1 border-b border-sacred-line pb-1"
        style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }}
      >
        {choices.map(({ lane, label }) => {
          const selected = lane === value;
          const [first, rest] = splitLabel(label);
          return (
            <label
              key={lane}
              className={cn(
                "motion-press flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-[50%] border-2 px-1 py-1.5 text-center text-sm font-medium transition-colors select-none",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                // Circled in pen, and bold (2026-12-07).
                selected ? "-rotate-1 border-accent font-bold text-fg" : "border-transparent text-sacred-muted hover:text-sacred-fg",
              )}
            >
              <input
                type="radio"
                name={name}
                value={lane}
                checked={selected}
                onChange={() => onChange(lane)}
                className="sr-only"
              />
              <span>
                {first}
                <span className="sr-only sm:not-sr-only">{rest}</span>
              </span>
              {lane === today && (
                <span className={cn("font-hand text-xs leading-tight font-normal", selected ? "text-muted" : "text-sacred-muted")}>
                  <span className="sr-only">, </span>Today’s pick
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
