"use client";

/**
 * The on-screen keyboard for the missing word. Each key is a real button,
 * named with what's known about its letter ("T, right spot"), marked with the
 * same shapes as the tiles. A physical keyboard works too (see the game).
 */
import { CornerDownLeft, Delete } from "lucide-react";
import type { MouseEvent } from "react";
import type { LetterMark } from "@/domain/daily/verse-wordle";
import { cn } from "@/lib/cn";
import { MARK_WORDS } from "./marks";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;

interface LetterKeyboardProps {
  marks: ReadonlyMap<string, LetterMark>;
  onLetter: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
  disabled?: boolean;
}

/** Keys are tiles (globals.css) with a shallower base. */
const keyBase = "tile h-12 min-w-0 flex-1 rounded-md [--tile-depth:3px] [--tile-edge:var(--line-strong)] disabled:opacity-45 sm:h-14";
const faceBase = "tile-face justify-center [--tile-line:var(--line-strong)] text-base font-semibold uppercase select-none";

/** A marked key's face: the same marks as the tiles, as fills that sit over the key's base. */
const keyMarkClasses: Record<LetterMark, string> = {
  correct: "border-fg [--tile-bg:var(--fg)] text-canvas",
  present: "border-dashed border-amber [--tile-tint:var(--amber-soft)] text-fg",
  absent: "border-line [--tile-bg:var(--surface-sunken)] text-subtle",
};

/**
 * A mouse click on a key doesn't move focus to it, so a physical Enter right after still submits the guess (it
 * would otherwise press the focused key again). Keyboard users who Tab to a key still focus it as usual.
 */
const keepFocus = (event: MouseEvent<HTMLButtonElement>) => event.preventDefault();

export function LetterKeyboard({ marks, onLetter, onEnter, onBackspace, disabled }: LetterKeyboardProps) {
  return (
    <div role="group" aria-label="Keyboard" className="flex w-full max-w-lg flex-col gap-2 self-center">
      {ROWS.map((row, rowIndex) => (
        <div key={row} className={cn("flex gap-1.5", rowIndex === 1 && "px-[5%]")}>
          {rowIndex === 2 && (
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={onEnter}
              disabled={disabled}
              aria-label="Enter guess"
              className={cn(keyBase, "flex-[1.6]")}
            >
              <span className={cn(faceBase, "text-sm normal-case")}>
                <CornerDownLeft aria-hidden className="size-4 sm:hidden" />
                <span aria-hidden className="hidden sm:inline">
                  Enter
                </span>
              </span>
            </button>
          )}
          {[...row].map((letter) => {
            const mark = marks.get(letter);
            return (
              <button
                key={letter}
                type="button"
                onMouseDown={keepFocus}
                onClick={() => onLetter(letter)}
                disabled={disabled}
                aria-label={mark ? `${letter.toUpperCase()}, ${MARK_WORDS[mark]}` : letter.toUpperCase()}
                className={keyBase}
              >
                <span className={cn(faceBase, mark && keyMarkClasses[mark])}>{letter}</span>
              </button>
            );
          })}
          {rowIndex === 2 && (
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={onBackspace}
              disabled={disabled}
              aria-label="Delete letter"
              className={cn(keyBase, "flex-[1.6]")}
            >
              <span className={faceBase}>
                <Delete aria-hidden className="size-5" />
              </span>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
