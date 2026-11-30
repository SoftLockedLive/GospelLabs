/**
 * How a daily puzzle's result looks: clue dots for Who am I? and letter tiles
 * for the missing word. Every mark is a shape and an icon as well as a tone,
 * and has words for screen readers, so nothing rests on colour. The tones are
 * the page's own ink and paper, in every theme, plus the amber status tone
 * for "in the word, wrong spot" so it never looks like a letter being typed.
 */
import { ArrowLeftRight, Check, X } from "lucide-react";
import type { LetterMark } from "@/domain/daily/verse-wordle";
import { cn } from "@/lib/cn";

/** Filled dots for the clues used, open dots for the clues not needed. Never a number on screen. */
export function ClueDots({ used, total, label, size = "md", className }: { used: number; total: number; label: string; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center", size === "sm" ? "gap-1" : size === "lg" ? "gap-2.5" : "gap-1.5", className)}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          aria-hidden
          // The result's hero dots come in one after another (a short stagger; none with reduced motion).
          style={size === "lg" ? ({ "--motion-index": index } as React.CSSProperties) : undefined}
          className={cn(
            "rounded-full border-2",
            size === "sm" ? "size-2.5" : size === "lg" ? "motion-reveal size-6" : "size-3.5",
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

/** Tile styles: solid ink, an amber fill with a dashed amber edge, or a quiet sunken square. */
export const markClasses: Record<LetterMark, string> = {
  correct: "border-2 border-fg bg-fg text-canvas",
  present: "border-2 border-dashed border-amber bg-amber-soft text-fg",
  absent: "border border-line bg-surface-sunken text-subtle",
};

export function LetterTile({ letter, mark, size = "md", index = 0 }: { letter?: string; mark?: LetterMark; size?: "sm" | "md"; index?: number }) {
  const Icon = mark ? MARK_ICONS[mark] : null;
  return (
    <span
      className={cn(
        "relative inline-flex items-center justify-center rounded-lg font-semibold uppercase",
        // 36px on phones, so the grid and the keyboard fit on one screen.
        size === "sm" ? "size-7 text-xs" : "size-9 text-base sm:size-13 sm:text-xl",
        mark ? cn(markClasses[mark], "motion-reveal") : letter ? "border-2 border-fg/70 bg-surface text-fg" : "border border-line-strong bg-surface",
      )}
      style={mark ? ({ "--motion-index": index } as React.CSSProperties) : undefined}
    >
      <span aria-hidden>{letter ?? ""}</span>
      {Icon && size === "md" && <Icon aria-hidden className="absolute top-0.5 right-0.5 size-2.5 sm:size-3" strokeWidth={2.5} />}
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

/** Groups of three: a cross in a ring for each mistake made, an empty ring for each one left. Never a number on screen. */
export function MistakeMarks({ used, total, label, size = "md", className }: { used: number; total: number; label: string; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center", size === "sm" ? "gap-1" : size === "lg" ? "gap-2.5" : "gap-1.5", className)}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          aria-hidden
          style={size === "lg" ? ({ "--motion-index": index } as React.CSSProperties) : undefined}
          className={cn(
            "inline-flex items-center justify-center rounded-full border-2",
            size === "sm" ? "size-3.5" : size === "lg" ? "motion-reveal size-7" : "size-5",
            index < used ? "border-fg bg-fg text-canvas" : "border-line-strong bg-transparent",
          )}
        >
          {index < used && <X className={size === "sm" ? "size-2.5" : size === "lg" ? "size-4" : "size-3.5"} strokeWidth={3} />}
        </span>
      ))}
    </span>
  );
}
