/**
 * How a daily puzzle's progress looks while it's played: clue dots for Who
 * am I? and Verse detective, mistake marks for Groups of three, and letter
 * tiles for the missing word (also kept on its result). Results otherwise say
 * how it went in words (resultWords), since unlabeled dots didn't read. Every mark is a shape and an icon as well as a tone,
 * and has words for screen readers, so nothing rests on colour. The tones are
 * the page's own ink and paper, in every theme, plus the amber status tone
 * for "in the word, wrong spot" so it never looks like a letter being typed.
 */
import { ArrowLeftRight, Check, X } from "lucide-react";
import type { ResultDetail } from "@/domain/daily/results";
import type { LetterMark } from "@/domain/daily/verse-wordle";
import { cn } from "@/lib/cn";

/** Filled dots for the clues used, open dots for the clues not needed. Never a number on screen. */
export function ClueDots({ used, total, label, className }: { used: number; total: number; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center gap-1.5", className)}>
      {Array.from({ length: total }, (_, index) => (
        <span key={index} aria-hidden className={cn("size-3.5 rounded-full border-2", index < used ? "border-fg bg-fg" : "border-line-strong bg-transparent")} />
      ))}
    </span>
  );
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * How a puzzle went, in words: "Solved with 2 clues", "Found it in 2 taps", "1 mistake". `short` is for a
 * history row, where the answer is beside it ("2 clues", "Answer shown"). Null when there's nothing to say
 * (the missing word shows its guess grid instead, except in a row).
 */
export function resultWords(type: string, detail: ResultDetail, { short = false }: { short?: boolean } = {}): string | null {
  const solved = detail.outcome === "solved";
  const said = (count: string) => (solved ? null : count ? `Answer shown after ${count}` : "Answer shown");
  if (type === "who-am-i" && detail.cluesUsed) {
    const clues = plural(detail.cluesUsed, "clue", "clues");
    return short ? (solved ? clues : "Answer shown") : (said(clues) ?? `Solved with ${clues}`);
  }
  if (type === "verse-detective" && detail.tapsUsed !== undefined) {
    const taps = detail.tapsUsed > 0 ? plural(detail.tapsUsed, "tap", "taps") : "";
    return short ? (solved ? taps || "Found it" : "Answer shown") : (said(taps) ?? (taps ? `Found it in ${taps}` : "Found it"));
  }
  if (type === "connections" && detail.mistakes !== undefined) {
    const made = detail.mistakes === 0 ? "No mistakes" : plural(detail.mistakes, "mistake", "mistakes");
    return short ? (solved ? made : "Answer shown") : (said(detail.mistakes === 0 ? "" : made.toLowerCase()) ?? made);
  }
  if (type === "escape-room" && detail.hintsUsed !== undefined) {
    const hints = detail.hintsUsed === 0 ? "No hints" : plural(detail.hintsUsed, "hint", "hints");
    return short ? (solved ? hints : "Answer shown") : (said("") ?? `Out with ${hints.toLowerCase()}`);
  }
  if (type === "verse-wordle" && short && detail.guesses?.length) {
    return solved ? plural(detail.guesses.length, "guess", "guesses") : "Answer shown";
  }
  // Given up on before the first guess: there's no grid to show it.
  if (type === "verse-wordle" && !solved && !detail.guesses?.length) return "Answer shown";
  return null;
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

/**
 * In the board's joined grid (2026-12-07: a crossword-style grid, the squares sharing their rules) the marks are
 * fills; the corner icon still says which is which without colour.
 */
const gridMarkClasses: Record<LetterMark, string> = {
  correct: "bg-fg text-canvas",
  present: "bg-amber-soft text-fg outline-2 -outline-offset-4 outline-dashed outline-amber",
  absent: "bg-surface-sunken text-subtle",
};

export function LetterTile({ letter, mark, size = "md", index = 0, hop = false }: { letter?: string; mark?: LetterMark; size?: "sm" | "md"; index?: number; hop?: boolean }) {
  const Icon = mark ? MARK_ICONS[mark] : null;
  const tile = (
    <span
      className={cn(
        "relative inline-flex items-center justify-center font-semibold uppercase",
        // 36px on phones, so the grid and the keyboard fit on one screen; never wider than the screen with big text.
        // The full-size board is one joined grid: its squares have no gaps or corners of their own (GuessGrid).
        size === "sm" ? "size-[min(1.75rem,9vw)] rounded-sm text-xs" : "size-[min(2.5rem,12vw)] text-lg sm:size-[min(3.25rem,12vw)] sm:text-2xl",
        // A guess's marks flip over one by one; a typed letter is pencilled into its square in the learner's hand.
        size === "sm"
          ? mark
            ? markClasses[mark]
            : "border-2 border-line-strong/70 bg-surface"
          : mark
            ? cn(gridMarkClasses[mark], "motion-flip")
            : letter
              ? "motion-pop bg-surface font-hand text-fg"
              : "bg-surface",
      )}
      style={mark ? ({ "--motion-index": index } as React.CSSProperties) : undefined}
    >
      <span aria-hidden>{letter ?? ""}</span>
      {Icon && size === "md" && <Icon aria-hidden className="absolute top-0.5 right-0.5 size-2.5 sm:size-3" strokeWidth={2.5} />}
      {letter && <span className="sr-only">{mark ? `${letter.toUpperCase()}, ${MARK_WORDS[mark]}` : letter.toUpperCase()}</span>}
    </span>
  );
  // The winning row hops, tile by tile, once its marks have turned over.
  return hop ? (
    <span className="motion-hop inline-flex" style={{ "--motion-index": index } as React.CSSProperties}>
      {tile}
    </span>
  ) : (
    tile
  );
}

export interface GuessRow {
  guess: string;
  marks: readonly LetterMark[];
}

/** The guesses as rows of tiles. `current` is the row being typed; empty rows fill up to `rows`. */
export function GuessGrid({ guesses, current, rows, size = "md", label, win = false }: { guesses: readonly GuessRow[]; current?: string; rows: number; size?: "sm" | "md"; label: string; /** The last guess found the word: its row hops. */ win?: boolean }) {
  const lines: { letters: string; marks?: readonly LetterMark[]; key: string }[] = guesses.map((row, i) => ({ letters: row.guess, marks: row.marks, key: `g${i}` }));
  if (current !== undefined && lines.length < rows) lines.push({ letters: current, key: "current" });
  while (lines.length < rows) lines.push({ letters: "", key: `e${lines.length}` });
  return (
    <ol aria-label={label} className={cn("flex flex-col", size === "sm" ? "gap-1" : "w-fit gap-px border-2 border-fg bg-line-strong")}>
      {lines.map((line, rowIndex) => (
        <li key={line.key} data-current={line.key === "current" || undefined} className={cn("flex", size === "sm" ? "gap-1" : "gap-px")}>
          <span className="sr-only">{line.marks ? `Guess ${rowIndex + 1}: ` : line.key === "current" && line.letters ? "Typing: " : ""}</span>
          {Array.from({ length: 5 }, (_, i) => (
            <LetterTile key={i} letter={line.letters[i]} mark={line.marks?.[i]} size={size} index={i} hop={win && rowIndex === guesses.length - 1} />
          ))}
        </li>
      ))}
    </ol>
  );
}

/** Groups of three: a cross in a ring for each mistake made, an empty ring for each one left. Never a number on screen. */
export function MistakeMarks({ used, total, label, className }: { used: number; total: number; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center gap-1.5", className)}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          aria-hidden
          className={cn("inline-flex size-5 items-center justify-center rounded-full border-2", index < used ? "border-fg bg-fg text-canvas" : "border-line-strong bg-transparent")}
        >
          {index < used && <X className="size-3.5" strokeWidth={3} />}
        </span>
      ))}
    </span>
  );
}
