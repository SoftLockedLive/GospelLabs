/**
 * Finds the sources a piece of text names, so a hint or a wrong-answer note that says "Look again at
 * Alma 7:12" can open that verse. Only what the text already says is linked; nothing is added to it.
 *
 *   - A scripture reference ("Alma 7:12", "Isaiah 53:4–5") links to the source in scope with the same book
 *     and chapter whose verses include it, and names the verses to mark. A reference outside every source's
 *     verses ("John 11:23" when only John 11:32–36 is shown) isn't linked: there'd be nothing to open.
 *   - A source's whole label ("Bible Dictionary: Grace", a talk's label, or "Alma 7:11–13") links to that
 *     source without marking any verse, and so does a reference to every verse it shows.
 *
 * Chapter-only references ("In Alma 7") and bare verse numbers ("verse 12") aren't linked.
 */
import type { Source } from "./content-schema";

export interface Cite {
  sourceId: string;
  /** The verses the text names, within the source's verses. Empty when it names the whole source. */
  verses: number[];
}

export interface CitedSegment {
  text: string;
  cite?: Cite;
}

type CitableSource = Pick<Source, "id" | "label" | "kind" | "verses">;

interface Range {
  sourceId: string;
  book: string;
  chapter: number;
  verses: number[];
}

const LABEL = /^(.+?) (\d+):(\d+)(?:[–-](\d+))?$/;

/** "Alma 7:11–13" → Alma, chapter 7, verses 11–13 (the verses shown, when the source has them). */
function rangeOf(source: CitableSource): Range | null {
  if (source.kind !== "scripture") return null;
  const match = LABEL.exec(source.label);
  if (!match) return null;
  const first = Number(match[3]);
  const last = match[4] ? Number(match[4]) : first;
  const verses = source.verses?.length ? source.verses.map((verse) => verse.number) : span(first, last);
  return { sourceId: source.id, book: match[1], chapter: Number(match[2]), verses };
}

const span = (first: number, last: number) => Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const DIGIT = /\d/;

/**
 * Whether a book name found at `at` is the end of a longer one: "John 4:16" inside "1 John 4:16" (or run on
 * from a word, as in "SaintJohn") is a different reference. Checked by hand rather than with a regex
 * lookbehind, which Safari before 16.4 can't parse.
 */
export function insideLongerName(text: string, at: number): boolean {
  const before = text[at - 1];
  if (before === undefined) return false;
  if (LETTER_OR_DIGIT.test(before)) return true;
  return before === " " && at >= 2 && DIGIT.test(text[at - 2]);
}

interface Match {
  start: number;
  end: number;
  cite: Cite;
}

/** Splits `text` into plain runs and runs that name one of `sources`. Joined back, the segments equal `text`. */
export function citeSegments(text: string, sources: readonly CitableSource[]): CitedSegment[] {
  const matches: Match[] = [];

  for (const source of sources) {
    for (let at = text.indexOf(source.label); at >= 0; at = text.indexOf(source.label, at + 1)) {
      matches.push({ start: at, end: at + source.label.length, cite: { sourceId: source.id, verses: [] } });
    }
  }

  const ranges = sources.map(rangeOf).filter((range): range is Range => !!range);
  const books = [...new Set(ranges.map((range) => range.book))].sort((a, b) => b.length - a.length);
  if (books.length) {
    const pattern = new RegExp(`(${books.map(escape).join("|")}) (\\d+):(\\d+)(?:[–-](\\d+))?(?!\\d)`, "gu");
    for (const match of text.matchAll(pattern)) {
      if (insideLongerName(text, match.index)) continue;
      const chapter = Number(match[2]);
      const first = Number(match[3]);
      const named = span(first, match[4] ? Number(match[4]) : first);
      let best: { range: Range; verses: number[] } | undefined;
      for (const range of ranges) {
        if (range.book !== match[1] || range.chapter !== chapter) continue;
        const verses = named.filter((verse) => range.verses.includes(verse));
        if (verses.length && (!best || verses.length > best.verses.length)) best = { range, verses };
      }
      if (!best) continue;
      // Naming every verse shown is naming the passage: it opens without marking any.
      const verses = best.verses.length === best.range.verses.length ? [] : best.verses;
      matches.push({ start: match.index, end: match.index + match[0].length, cite: { sourceId: best.range.sourceId, verses } });
    }
  }

  // Earliest first, the longer of two at the same place, and no overlaps.
  matches.sort((a, b) => a.start - b.start || b.end - a.end);
  const segments: CitedSegment[] = [];
  let at = 0;
  for (const match of matches) {
    if (match.start < at) continue;
    if (match.start > at) segments.push({ text: text.slice(at, match.start) });
    segments.push({ text: text.slice(match.start, match.end), cite: match.cite });
    at = match.end;
  }
  if (at < text.length) segments.push({ text: text.slice(at) });
  return segments;
}
