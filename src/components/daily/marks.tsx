/**
 * How a daily puzzle's result looks: clue dots for Who am I? and letter tiles
 * for the missing word. Every mark is a shape and an icon as well as a tone,
 * and has words for screen readers, so nothing rests on colour. The tones are
 * the page's own ink and paper, in every theme: no game colours.
 */
import { ArrowLeftRight, Check, X } from "lucide-react";
import type { LetterMark } from "@/domain/daily/verse-wordle";
import { cn } from "@/lib/cn";

/** Filled dots for the clues used, open dots for the clues not needed. Never a number on screen. */
export function ClueDots({ used, total, label, size = "md", className }: { used: number; total: number; label: string; size?: "sm" | "md"; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center", size === "sm" ? "gap-1" : "gap-1.5", className)}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          aria-hidden
          className={cn(
            "rounded-full border-2",
            size === "sm" ? "size-2.5" : "size-3.5",
            index < used ? "border-fg bg-fg" : "border-line-strong bg-transparent",
          )}
        />
      ))}
    </span>
  );
}

export const MARK_WORDS: Record<LetterMark, string> = {
  correct: "right spot",
  present: "in the word, wrong spot",
  absent: "not in the word",
};

const MARK_ICONS = { correct: Check, present: ArrowLeftRight, absent: X } as const;

/** Tile styles: solid ink, a dashed outline, or a quiet sunken square. */
export const markClasses: Record<LetterMark, string> = {
  correct: "border-2 border-fg bg-fg text-canvas",
  present: "border-2 border-dashed border-fg bg-surface text-fg",
  absent: "border border-line bg-surface-sunken text-subtle",
};

export function LetterTile({ letter, mark, size = "md", index = 0 }: { letter?: string; mark?: LetterMark; size?: "sm" | "md"; index?: number }) {
  const Icon = mark ? MARK_ICONS[mark] : null;
  return (
    <span
      className={cn(
        "relative inline-flex items-center justify-center rounded-lg font-semibold uppercase",
        size === "sm" ? "size-7 text-xs" : "size-11 text-lg sm:size-13 sm:text-xl",
        mark ? cn(markClasses[mark], "motion-reveal") : letter ? "border-2 border-fg/70 bg-surface text-fg" : "border border-line-strong bg-surface",
      )}
      style={mark ? ({ "--motion-index": index } as React.CSSProperties) : undefined}
    >
      <span aria-hidden>{letter ?? ""}</span>
      {Icon && size === "md" && <Icon aria-hidden className="absolute top-0.5 right-0.5 size-3" strokeWidth={2.5} />}
      {letter && <span className="sr-only">{mark ? `${letter.toUpperCase()}, ${MARK_WORDS[mark]}` : letter.toUpperCase()}</span>}
    </span>
  );
}

export interface GuessRow {
  guess: string;
  marks: readonly LetterMark[];
}

/** The guesses as rows of tiles. `current` is the row being typed; empty rows fill up to `rows`. */
export function GuessGrid({ guesses, current, rows, size = "md", label }: { guesses: readonly GuessRow[]; current?: string; rows: number; size?: "sm" | "md"; label: string }) {
  const lines: { letters: string; marks?: readonly LetterMark[]; key: string }[] = guesses.map((row, i) => ({ letters: row.guess, marks: row.marks, key: `g${i}` }));
  if (current !== undefined && lines.length < rows) lines.push({ letters: current, key: "current" });
  while (lines.length < rows) lines.push({ letters: "", key: `e${lines.length}` });
  return (
    <ol aria-label={label} className={cn("flex flex-col", size === "sm" ? "gap-1" : "gap-1.5")}>
      {lines.map((line, rowIndex) => (
        <li key={line.key} className={cn("flex", size === "sm" ? "gap-1" : "gap-1.5")}>
          <span className="sr-only">{line.marks ? `Guess ${rowIndex + 1}: ` : line.key === "current" && line.letters ? "Typing: " : ""}</span>
          {Array.from({ length: 5 }, (_, i) => (
            <LetterTile key={i} letter={line.letters[i]} mark={line.marks?.[i]} size={size} index={i} />
          ))}
        </li>
      ))}
    </ol>
  );
}
