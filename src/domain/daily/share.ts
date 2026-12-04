/**
 * The plain-text share of today's result: spoiler-free (no answer, no
 * letters, no phrase, no group), with the puzzle's number and date, the clue
 * or tap dots, the guess grid, or the checks of a Groups of three, and a link
 * to the puzzle page. Never the streak.
 */
import { formatShortDateKey, type DateKey } from "./date";
import { DAILY_TYPE_LABELS, type DailyType } from "./schema";
import { decodeMarks, type LetterMark } from "./verse-wordle";

/** Shapes, not colours: a filled dot for a clue used, an open one for a clue not needed. */
export const CLUE_DOT = { used: "●", unused: "○" } as const;

/** One symbol per letter mark, also used on the page beside each tile. */
export const MARK_SYMBOLS: Record<LetterMark, string> = { correct: "●", present: "◐", absent: "○" };

/** Groups of three: one symbol per check, a filled square for a group found and a cross for a miss. */
export const TRY_SYMBOLS = { g: "■", m: "✕" } as const;

export const trySymbols = (tries: string) => [...tries].map((mark) => TRY_SYMBOLS[mark as keyof typeof TRY_SYMBOLS] ?? "").join("");

/** Escape room: one symbol per lock, full when opened alone, half with a hint, empty when shown. */
export const LOCK_SYMBOLS = { n: "■", h: "◧", s: "□" } as const;

export const lockSymbols = (locks: string) => [...locks].map((mark) => LOCK_SYMBOLS[mark as keyof typeof LOCK_SYMBOLS] ?? "").join("");

export const clueDots = (cluesUsed: number, clueCount: number) =>
  CLUE_DOT.used.repeat(Math.min(cluesUsed, clueCount)) + CLUE_DOT.unused.repeat(Math.max(clueCount - cluesUsed, 0));

export interface ShareInput {
  type: DailyType;
  date: DateKey;
  number: number | null;
  outcome: "solved" | "revealed";
  cluesUsed?: number;
  clueCount?: number;
  marks?: readonly string[];
  tapsUsed?: number;
  phraseCount?: number;
  tries?: string;
  locks?: string;
  /** The puzzle page, e.g. https://gospellabs.softlockedlive.com/daily */
  url: string;
}

export function shareText(input: ShareInput): string {
  const heading = `Gospel Labs daily puzzle${input.number ? ` #${input.number}` : ""} · ${formatShortDateKey(input.date)}`;
  const lines = [heading, DAILY_TYPE_LABELS[input.type]];
  if (input.type === "who-am-i" && input.cluesUsed && input.clueCount) {
    lines.push(input.outcome === "solved" ? clueDots(input.cluesUsed, input.clueCount) : `${clueDots(input.cluesUsed, input.clueCount)} (answer shown)`);
  }
  if (input.type === "verse-wordle" && input.marks) {
    lines.push(...input.marks.map((codes) => decodeMarks(codes).map((mark) => MARK_SYMBOLS[mark]).join("")));
    if (input.outcome === "revealed") lines.push("(answer shown)");
  }
  if (input.type === "verse-detective" && input.tapsUsed !== undefined && input.phraseCount) {
    const dots = clueDots(input.tapsUsed, input.phraseCount);
    lines.push(input.outcome === "solved" ? dots : `${dots} (answer shown)`);
  }
  if (input.type === "connections" && input.tries !== undefined) {
    const symbols = trySymbols(input.tries);
    if (input.outcome === "solved") lines.push(symbols);
    else lines.push(symbols ? `${symbols} (answer shown)` : "(answer shown)");
  }
  if (input.type === "escape-room" && input.locks) {
    lines.push(`${lockSymbols(input.locks)}${input.outcome === "revealed" ? " (answer shown)" : ""}`);
  }
  lines.push("", input.url);
  return lines.join("\n");
}
