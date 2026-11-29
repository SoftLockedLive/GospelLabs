"use client";

/**
 * The on-screen keyboard for the missing word. Each key is a real button,
 * named with what's known about its letter ("T, right spot"), marked with the
 * same shapes as the tiles. A physical keyboard works too (see the game).
 */
import { CornerDownLeft, Delete } from "lucide-react";
import type { LetterMark } from "@/domain/daily/verse-wordle";
import { cn } from "@/lib/cn";
import { MARK_WORDS, markClasses } from "./marks";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;

interface LetterKeyboardProps {
  marks: ReadonlyMap<string, LetterMark>;
  onLetter: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
  disabled?: boolean;
}

const keyBase =
  "motion-press flex h-12 min-w-0 flex-1 items-center justify-center rounded-lg text-base font-semibold uppercase select-none disabled:opacity-45 sm:h-13";

export function LetterKeyboard({ marks, onLetter, onEnter, onBackspace, disabled }: LetterKeyboardProps) {
  return (
    <div role="group" aria-label="Keyboard" className="flex w-full max-w-lg flex-col gap-1.5 self-center">
      {ROWS.map((row, rowIndex) => (
        <div key={row} className={cn("flex gap-1", rowIndex === 1 && "px-[5%]")}>
          {rowIndex === 2 && (
            <button
              type="button"
              onClick={onEnter}
              disabled={disabled}
              aria-label="Enter guess"
              className={cn(keyBase, "flex-[1.6] border border-line-strong bg-surface text-sm normal-case")}
            >
              <CornerDownLeft aria-hidden className="size-4 sm:hidden" />
              <span aria-hidden className="hidden sm:inline">
                Enter
              </span>
            </button>
          )}
          {[...row].map((letter) => {
            const mark = marks.get(letter);
            return (
              <button
                key={letter}
                type="button"
                onClick={() => onLetter(letter)}
                disabled={disabled}
                aria-label={mark ? `${letter.toUpperCase()}, ${MARK_WORDS[mark]}` : letter.toUpperCase()}
                className={cn(keyBase, mark ? markClasses[mark] : "border border-line-strong bg-surface text-fg hover:bg-surface-raised")}
              >
                {letter}
              </button>
            );
          })}
          {rowIndex === 2 && (
            <button type="button" onClick={onBackspace} disabled={disabled} aria-label="Delete letter" className={cn(keyBase, "flex-[1.6] border border-line-strong bg-surface")}>
              <Delete aria-hidden className="size-5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
