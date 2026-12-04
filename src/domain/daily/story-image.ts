/**
 * The story image of today's result (4.8): what goes on a 1080×1920 picture for an Instagram story, drawn on the
 * device (components/daily/story-image.ts). It follows the share text's rules (share.ts): the puzzle's number and
 * date, its type, how it went in words and marks, the app's name and address. Never the answer (no letters, no
 * phrase, no group), and never the streak.
 */
import { formatShortDateKey } from "./date";
import { DAILY_TYPE_LABELS } from "./schema";
import type { ShareInput } from "./share";
import { decodeMarks, type LetterMark } from "./verse-wordle";

export const STORY_SIZE = { width: 1080, height: 1920 } as const;

/** How it went, as shapes: the guess grid (marks only), clue or tap dots, or the checks of a Groups of three. */
export type StoryMarks =
  | { kind: "grid"; rows: LetterMark[][] }
  | { kind: "dots"; used: number; total: number }
  | { kind: "tries"; tries: ("found" | "miss")[] };

export interface StoryCard {
  app: string;
  /** "Daily puzzle #12 · Dec 1" */
  kicker: string;
  /** "Missing word" */
  title: string;
  marks: StoryMarks | null;
  /** "Solved with 2 clues", "Answer shown after 3 guesses"… (marks.tsx resultWords). */
  words: string | null;
  /** The address without https:// or the date, e.g. "gospellabs.softlockedlive.com/daily". */
  link: string;
}

export function storyCard(input: ShareInput, words: string | null): StoryCard {
  const kicker = `Daily puzzle${input.number ? ` #${input.number}` : ""} · ${formatShortDateKey(input.date)}`;
  let marks: StoryMarks | null = null;
  if (input.type === "verse-wordle" && input.marks?.length) marks = { kind: "grid", rows: input.marks.map((codes) => decodeMarks(codes)) };
  if (input.type === "who-am-i" && input.cluesUsed && input.clueCount) marks = { kind: "dots", used: Math.min(input.cluesUsed, input.clueCount), total: input.clueCount };
  if (input.type === "verse-detective" && input.tapsUsed !== undefined && input.phraseCount) {
    marks = { kind: "dots", used: Math.min(input.tapsUsed, input.phraseCount), total: input.phraseCount };
  }
  if (input.type === "connections" && input.tries) marks = { kind: "tries", tries: [...input.tries].map((mark) => (mark === "g" ? "found" : "miss")) };
  if (input.type === "escape-room" && input.locks) marks = { kind: "dots", used: [...input.locks].filter((mark) => mark !== "s").length, total: input.locks.length };
  return { app: "Gospel Labs", kicker, title: DAILY_TYPE_LABELS[input.type], marks, words, link: storyLink(input.url) };
}

/** The puzzle page's address as it reads on a picture: host and path, no scheme, no query. */
export function storyLink(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/[?#].*$/, "");
  }
}

/** "gospel-labs-12.png", or the date when the puzzle has no number. */
export const storyFileName = (input: Pick<ShareInput, "number" | "date">) => `gospel-labs-${input.number ?? input.date}.png`;
