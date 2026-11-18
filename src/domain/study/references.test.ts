import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STUDY_CONTENT } from "@/lib/study-content";
import { activitySourceIds, resolveActivity } from "./content-registry";
import type { Source } from "./content-schema";
import { DIFFICULTIES } from "./vocabulary";
import { citeSegments, insideLongerName } from "./references";

const verses = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => ({ number: first + i, text: `Verse ${first + i}.` }));
const alma: Source = { id: "alma-7-11-13", kind: "scripture", label: "Alma 7:11–13", url: "https://example.org/alma", verses: verses(11, 13) };
const isaiah: Source = { id: "isaiah-53-3-5", kind: "scripture", label: "Isaiah 53:3–5", url: "https://example.org/isaiah", verses: verses(3, 5) };
const john: Source = { id: "john-4-16", kind: "scripture", label: "1 John 4:16–19", url: "https://example.org/1john", verses: verses(16, 19) };
const talk: Source = { id: "talk", kind: "speaker", label: "Dieter F. Uchtdorf, “The Gift of Grace”", url: "https://example.org/talk" };

const linked = (text: string, sources: Source[]) =>
  citeSegments(text, sources)
    .filter((segment) => segment.cite)
    .map((segment) => ({ text: segment.text, ...segment.cite }));

describe("citeSegments", () => {
  it("links a verse the text names to the source that shows it, marking that verse", () => {
    expect(linked("Look again at Alma 7:12, where He takes them upon Him.", [alma, isaiah])).toEqual([
      { text: "Alma 7:12", sourceId: "alma-7-11-13", verses: [12] },
    ]);
    expect(linked("Isaiah 53:4–5 names both.", [alma, isaiah])).toEqual([{ text: "Isaiah 53:4–5", sourceId: "isaiah-53-3-5", verses: [4, 5] }]);
  });

  it("keeps the text exactly as written", () => {
    const text = "Compare Alma 7:13 with Isaiah 53:5, and reread Dieter F. Uchtdorf, “The Gift of Grace”.";
    expect(
      citeSegments(text, [alma, isaiah, talk])
        .map((segment) => segment.text)
        .join(""),
    ).toBe(text);
  });

  it("opens a whole passage or a talk without marking a verse", () => {
    expect(linked("Reread Alma 7:11–13 and Dieter F. Uchtdorf, “The Gift of Grace”.", [alma, talk])).toEqual([
      { text: "Alma 7:11–13", sourceId: "alma-7-11-13", verses: [] },
      { text: "Dieter F. Uchtdorf, “The Gift of Grace”", sourceId: "talk", verses: [] },
    ]);
  });

  it("links only what a source on the step shows", () => {
    // Outside the verses shown, a chapter alone, another chapter, and a source the step doesn't have.
    expect(linked("Alma 7:20 says more. In Alma 7 He suffers. Alma 8:1 moves on. Isaiah 53:4 too.", [alma])).toEqual([]);
    // A reference that runs past the verses shown marks the ones that are.
    expect(linked("See Alma 7:12–14.", [alma])).toEqual([{ text: "Alma 7:12–14", sourceId: "alma-7-11-13", verses: [12, 13] }]);
  });

  it("doesn't read one book's name inside another's", () => {
    const johnGospel: Source = { ...john, id: "john-gospel", label: "John 4:16–19" };
    expect(linked("1 John 4:16 says God is love.", [johnGospel])).toEqual([]);
    expect(linked("1 John 4:16 says God is love.", [john, johnGospel])).toEqual([{ text: "1 John 4:16", sourceId: "john-4-16", verses: [16] }]);
  });
});

describe("insideLongerName", () => {
  it("finds a book name that ends a longer one", () => {
    expect(insideLongerName("1 John 4:16", 2)).toBe(true);
    expect(insideLongerName("See 3 Nephi 11:14", 6)).toBe(true);
    expect(insideLongerName("SaintJohn 4:16", 5)).toBe(true);
    expect(insideLongerName("Évangile2John", 9)).toBe(true);
  });

  it("lets a book name stand at the start, or after a space, a quote, or a bracket", () => {
    expect(insideLongerName("John 4:16", 0)).toBe(false);
    expect(insideLongerName("Read John 4:16", 5)).toBe(false);
    expect(insideLongerName("(John 4:16)", 1)).toBe(false);
    expect(insideLongerName("“John 4:16”", 1)).toBe(false);
    expect(insideLongerName("in verse 12, John 4:16", 13)).toBe(false);
  });
});

describe("browser support", () => {
  // Safari before 16.4 can't parse a regex lookbehind, and one in app code stops the whole script from loading.
  it("uses no regex lookbehind in app code", () => {
    const root = join(__dirname, "..", "..");
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
      });
    const all = files(root);
    expect(all.length).toBeGreaterThan(100);
    const offenders = all.filter((path) => /\(\?<[!=]/.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("hints and wrong-answer notes in the shipped investigations", () => {
  it("link the verses they name to the step's own sources", () => {
    let named = 0;
    for (const investigation of STUDY_CONTENT.investigations) {
      const steps = [...investigation.steps, ...investigation.branches.flatMap((branch) => branch.steps)];
      for (const step of steps) {
        for (const difficulty of DIFFICULTIES) {
          const { activity } = resolveActivity(step, difficulty);
          if (activity.type === "reflect") continue;
          const scope = [...new Set([...activitySourceIds(activity), ...step.sourceIds])]
            .map((id) => STUDY_CONTENT.sources.get(id))
            .filter((source): source is Source => !!source);
          for (const hint of activity.hints) {
            const cites = citeSegments(hint, scope).filter((segment) => segment.cite);
            for (const segment of cites) expect(scope.map((source) => source.id)).toContain(segment.cite!.sourceId);
            named += cites.length;
          }
        }
      }
    }
    // Plenty of the hints already name a verse; this keeps the linking from silently finding none.
    expect(named).toBeGreaterThan(50);
  });
});
