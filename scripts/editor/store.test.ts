import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { quotationsIn } from "../lib/verify-content.mjs";
import { investigationContentSchema } from "../../src/domain/study/content-schema";
import { appImportsOfEditor, EDITOR_MARKER, editorFilesIn } from "./check-build.mjs";
import { classifyField, listFields } from "./fields";
import { replaceStrings, stringRanges } from "./json-text";
import { contentType } from "./registry";
import { getItem, listItems, saveItem, type Verifier } from "./store";

const repo = fileURLToPath(new URL("../../", import.meta.url));
let root: string;

beforeEach(async () => {
  // Each test edits its own copy of the real content, so the cross-file checks see everything the build sees.
  root = await mkdtemp(path.join(tmpdir(), "gl-editor-"));
  await cp(path.join(repo, "src/content"), path.join(root, "src/content"), { recursive: true });
  await mkdir(path.join(root, "src/data"), { recursive: true });
  await cp(path.join(repo, "src/data/question-bank.json"), path.join(root, "src/data/question-bank.json"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const read = (file: string) => readFile(path.join(root, file), "utf8");

/** Every quotation the content already makes: it has passed `verify:study`, so the original pages contain it. */
let verifiedQuotations = "";
beforeAll(async () => {
  const files = await Promise.all(
    ["investigations", "attributes", "passages", "connect"].map(async (dir) => {
      const names = (await readdir(path.join(repo, "src/content", dir))).filter((name) => name.endsWith(".json"));
      return Promise.all(names.map(async (name) => JSON.parse(await readFile(path.join(repo, "src/content", dir, name), "utf8"))));
    }),
  );
  verifiedQuotations = files.flat().flatMap((data) => quotationsIn(data).map((q: { quotation: string }) => q.quotation)).join("\n");
});

/**
 * A verifier that never touches the network: `verifySource` answers `problem`; offline, quotations come
 * only from the stored verses and excerpts, and "online" the original pages hold every verified quotation.
 */
const offlineVerifier = (problem: string | null = null): Verifier & { verifySource: ReturnType<typeof vi.fn> } => ({
  verifySource: vi.fn(async () => problem),
  sourceText: async (source, { offline }) => {
    const { verses = [], excerpt } = source as { verses?: { text: string }[]; excerpt?: string };
    return [...verses.map((verse) => verse.text), excerpt ?? "", offline ? "" : verifiedQuotations].join("\n");
  },
});

/** Lines that differ between two texts of the same length in lines. */
function changedLines(before: string, after: string) {
  const a = before.split("\n");
  const b = after.split("\n");
  expect(b.length).toBe(a.length);
  return a.flatMap((line, i) => (line === b[i] ? [] : [{ before: line, after: b[i] }]));
}

async function firstDraft() {
  const draft = (await listItems(root)).find((item) => item.reviewStatus === "ai-draft");
  if (!draft) throw new Error("expected at least one ai-draft item in the content");
  return draft;
}

describe("listing", () => {
  it("lists every content type with its review status and a preview path", async () => {
    const items = await listItems(root);
    expect(new Set(items.map((item) => item.type))).toEqual(new Set(["daily", "puzzle-packs", "connect", "investigations", "attributes", "passages", "case-files", "questions"]));
    for (const item of items) {
      expect(["ai-draft", "ceo-reviewed", "leader-reviewed"]).toContain(item.reviewStatus);
      expect(item.title.length).toBeGreaterThan(0);
      expect(item.preview).toMatch(/^\//);
    }
  });

  it("gives daily puzzles their go-live date and puzzle type, and nothing else a date", async () => {
    const items = await listItems(root);
    const puzzles = JSON.parse(await readFile(path.join(root, "src/content/daily/puzzles.json"), "utf8")).puzzles as { id: string; date: string }[];
    for (const item of items) {
      if (item.type === "daily") {
        expect(item.goLive).toBe(puzzles.find((puzzle) => puzzle.id === item.id)!.date);
        expect(["Who am I?", "Mystery word", "Verse detective", "Groups of three", "Escape room"]).toContain(item.kind);
      } else {
        expect(item.goLive).toBeNull();
        expect(item.kind).toBeNull();
      }
    }
  });

  it("shows text fields and scripture fields, and hides ids and references", async () => {
    const detail = await getItem(root, "investigations", "one-by-one");
    const kinds = new Set(detail!.fields.map((field) => field.kind));
    expect(kinds).toEqual(new Set(["status", "text", "scripture"]));
    expect(detail!.fields.some((field) => field.path.at(-1) === "id")).toBe(false);
    expect(detail!.fields.some((field) => field.path.includes("sourceIds"))).toBe(false);
  });
});

describe("Mark reviewed", () => {
  it("changes only the reviewStatus line of the file", async () => {
    const draft = await firstDraft();
    const before = await read(draft.file);
    const result = await saveItem(root, { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: true, written: true, item: { reviewStatus: "ceo-reviewed" } });
    expect(changedLines(before, await read(draft.file))).toEqual([
      { before: expect.stringContaining('"reviewStatus": "ai-draft"'), after: expect.stringContaining('"reviewStatus": "ceo-reviewed"') },
    ]);
  });

  it("refuses a review status that doesn't exist", async () => {
    const draft = await firstDraft();
    const result = await saveItem(root, { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "approved" }] }, offlineVerifier());
    expect(result.ok).toBe(false);
  });
});

describe("saving text", () => {
  it("writes the new wording and nothing else, keeping indentation and key order", async () => {
    const item = (await getItem(root, "investigations", "one-by-one"))!;
    const before = await read(item.file);
    const result = await saveItem(root, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: ["hook"], value: "A new hook quoting “purple elephants on the mountain”." }] }, offlineVerifier());
    // The curly-quoted word isn't in the sources, so the quotation check refuses it…
    expect(result.ok).toBe(false);
    expect(await read(item.file)).toBe(before);

    const ok = await saveItem(root, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: ["hook"], value: "A new hook in the owner's own words.\nOn two lines." }] }, offlineVerifier());
    expect(ok).toMatchObject({ ok: true, written: true });
    const after = await read(item.file);
    expect(changedLines(before, after)).toEqual([{ before: expect.stringContaining('"hook":'), after: '  "hook": "A new hook in the owner\'s own words.\\nOn two lines.",' }]);
    // The file still matches the file format exactly: no computed fields such as estimatedMinutes.
    const saved = JSON.parse(after);
    expect(saved.estimatedMinutes).toBeUndefined();
    expect(investigationContentSchema.safeParse(saved).success).toBe(true);
  });

  it("keeps the question bank's inline arrays as they were", async () => {
    const question = (await listItems(root)).find((item) => item.type === "questions")!;
    const before = await read(question.file);
    const result = await saveItem(root, { type: "questions", id: question.id, hash: question.hash, changes: [{ path: ["question"], value: `${question.title} (reworded)` }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: true, written: true });
    const after = await read(question.file);
    expect(changedLines(before, after)).toHaveLength(1);
    expect(after).toContain('"tags": ["');
  });

  it("validates with the file-format schema and writes nothing on failure", async () => {
    const item = (await getItem(root, "investigations", "one-by-one"))!;
    const before = await read(item.file);
    const empty = await saveItem(root, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: ["title"], value: "   " }] }, offlineVerifier());
    expect(empty).toEqual({ ok: false, errors: [expect.stringMatching(/^title: Must not be empty/)] });
    const long = await saveItem(root, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: ["title"], value: "x".repeat(81) }] }, offlineVerifier());
    expect(long.ok).toBe(false);
    expect(await read(item.file)).toBe(before);
  });

  it("uses investigationContentSchema for investigations, never the read-only investigationSchema", () => {
    expect(contentType("investigations")!.schema).toBe(investigationContentSchema);
  });

  it("refuses ids, links, and structure", async () => {
    const item = (await getItem(root, "investigations", "one-by-one"))!;
    const before = await read(item.file);
    for (const change of [
      { path: ["id"], value: "renamed" },
      { path: ["steps", 0, "phase"], value: "evidence" },
      { path: ["steps", 0, "sourceIds", 0], value: "other" },
      { path: ["steps"], value: "not a list" },
      { path: ["nonexistent"], value: "new field" },
    ]) {
      const result = await saveItem(root, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [change] }, offlineVerifier());
      expect(result.ok, JSON.stringify(change)).toBe(false);
    }
    expect(await read(item.file)).toBe(before);
  });

  it("refuses to overwrite an item that changed since it was opened", async () => {
    const draft = await firstDraft();
    const result = await saveItem(root, { type: draft.type, id: draft.id, hash: "stale", changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: false, errors: [expect.stringContaining("changed on disk")] });
  });

  it("saves one Connect session without disturbing the others in the same file", async () => {
    const sessions = (await listItems(root)).filter((item) => item.type === "connect");
    const [a, b] = sessions;
    expect((await saveItem(root, { type: "connect", id: a.id, hash: a.hash, changes: [{ path: ["title"], value: "First, renamed" }] }, offlineVerifier())).ok).toBe(true);
    // b was listed before a's save; its own hash is still current, so it saves too.
    expect((await saveItem(root, { type: "connect", id: b.id, hash: b.hash, changes: [{ path: ["title"], value: "Second, renamed" }] }, offlineVerifier())).ok).toBe(true);
    const titles = JSON.parse(await read("src/content/connect/sessions.json")).sessions.map((s: { title: string }) => s.title);
    expect(titles.slice(0, 2)).toEqual(["First, renamed", "Second, renamed"]);
  });
});

describe("saves to one file at the same time", () => {
  /** An intro change quoting the session's own verse, so the save runs the (slowed) quotation check. */
  async function quotingChange(id: string) {
    const detail = (await getItem(root, "connect", id))!;
    const verse = detail.fields.find((field) => field.path[0] === "sources" && field.path.includes("verses") && field.path.at(-1) === "text")!;
    const words = verse.value.split(/\s+/).slice(0, 4).join(" ").replace(/[,.;:!?]+$/, "");
    return { type: "connect", id, hash: detail.hash, changes: [{ path: ["intro"], value: `${detail.fields.find((f) => f.path[0] === "intro")!.value} It says “${words}”.` }] };
  }
  const slowVerifier = (during?: () => Promise<void>): Verifier => {
    const base = offlineVerifier();
    let first = true;
    return {
      verifySource: base.verifySource,
      sourceText: async (source, options) => {
        if (first) {
          first = false;
          await during?.();
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
        return base.sourceText(source, options);
      },
    };
  };

  it("keeps both edits when two saves to different items overlap", async () => {
    const [a, b] = (await listItems(root)).filter((item) => item.type === "connect");
    const requests = [await quotingChange(a.id), await quotingChange(b.id)];
    const results = await Promise.all(requests.map((request) => saveItem(root, request, slowVerifier())));
    expect(results.map((result) => result.ok)).toEqual([true, true]);
    const sessions = JSON.parse(await read("src/content/connect/sessions.json")).sessions;
    expect(sessions[0].intro).toBe(requests[0].changes[0].value);
    expect(sessions[1].intro).toBe(requests[1].changes[0].value);
  });

  it("refuses to write when the file changed on disk during the checks", async () => {
    const [a] = (await listItems(root)).filter((item) => item.type === "connect");
    const file = "src/content/connect/sessions.json";
    const request = await quotingChange(a.id);
    const edited = (await read(file)).replace('"sessions": [', '"sessions":  [');
    const result = await saveItem(root, request, slowVerifier(() => writeFile(path.join(root, file), edited)));
    expect(result).toMatchObject({ ok: false, errors: [expect.stringContaining("changed on disk while")] });
    expect(await read(file)).toBe(edited);
  });
});

describe("scripture fields", () => {
  it("are locked unless unlocked", async () => {
    const item = (await getItem(root, "investigations", "one-by-one"))!;
    const verse = item.fields.find((field) => field.kind === "scripture" && field.path.includes("verses"))!;
    const result = await saveItem(root, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: verse.path, value: `${verse.value} Amen.` }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: false, errors: [expect.stringContaining("locked")] });
  });

  /** A source summary in a source declared by only one file, so the shared-source check doesn't get there first. */
  async function uniqueSourceField() {
    const items = await listItems(root);
    const all = await Promise.all(items.filter((item) => item.type !== "questions").map((item) => getItem(root, item.type, item.id)));
    const counts = new Map<string, number>();
    for (const detail of all) for (const field of detail!.fields) if (field.path[0] === "sources" && field.path.at(-1) === "label") counts.set(field.value, (counts.get(field.value) ?? 0) + 1);
    let target: { type: string; id: string; hash: string; file: string; path: (string | number)[]; value: string } | undefined;
    for (const detail of all) {
      const summary = detail!.fields.find((field) => field.path[0] === "sources" && field.path.at(-1) === "summary");
      const label = summary && detail!.fields.find((field) => field.path[0] === "sources" && field.path[1] === summary.path[1] && field.path.at(-1) === "label");
      if (summary && label && counts.get(label.value) === 1) {
        target = { ...detail!, path: summary.path, value: summary.value };
        break;
      }
    }
    expect(target, "a source with a summary used by one file").toBeDefined();
    return target!;
  }

  it("refuse a changed source the verifier can't check (another host)", async () => {
    const target = await uniqueSourceField();
    const before = await read(target.file);
    const verifier: Verifier = {
      verifySource: async (_source, manual) => {
        manual.push("example: https://example.org (content not checked automatically)");
        return null;
      },
      sourceText: offlineVerifier().sourceText,
    };
    const request = { type: target.type, id: target.id, hash: target.hash, changes: [{ path: target.path, value: `${target.value} More.` }], unlockScripture: true };
    expect(await saveItem(root, request, verifier)).toMatchObject({ ok: false, errors: [expect.stringContaining("can't be checked automatically")] });
    expect(await read(target.file)).toBe(before);
  });

  it("run the word-for-word verifier on the changed source and write nothing when it fails", async () => {
    const target = await uniqueSourceField();
    const before = await read(target.file);
    const request = { type: target.type, id: target.id, hash: target.hash, changes: [{ path: target.path, value: `${target.value} More.` }], unlockScripture: true };

    const failing = offlineVerifier("verse 3 differs from the original");
    const result = await saveItem(root, request, failing);
    expect(result).toMatchObject({ ok: false, errors: [expect.stringContaining("verse 3 differs from the original")] });
    expect(failing.verifySource).toHaveBeenCalledTimes(1);
    expect(await read(target.file)).toBe(before);

    const passing = offlineVerifier(null);
    expect(await saveItem(root, request, passing)).toMatchObject({ ok: true, written: true });
    expect(passing.verifySource).toHaveBeenCalledTimes(1);
  });

  it("are checked against the rest of the content (a phrase must be in its verse)", async () => {
    const session = (await getItem(root, "connect", (await listItems(root)).find((item) => item.type === "connect")!.id))!;
    const phrase = session.fields.find((field) => field.path.at(-1) === "phrase")!;
    expect(phrase.kind).toBe("scripture");
    const result = await saveItem(root, { type: "connect", id: session.id, hash: session.hash, changes: [{ path: phrase.path, value: "words that are not in the verse" }], unlockScripture: true }, offlineVerifier());
    expect(result.ok).toBe(false);
  });
});

describe("daily puzzles", () => {
  const FILE = "src/content/daily/puzzles.json";

  it("save a text edit to one puzzle, leaving the other puzzles and the verses alone", async () => {
    const item = (await getItem(root, "daily", "naaman-servants"))!;
    expect(item.reviewStatus).toBe("ai-draft");
    expect(item.fields.find((field) => field.path.join(".") === "answer.optionId")).toBeUndefined();
    const before = await read(FILE);
    const result = await saveItem(root, { type: "daily", id: "naaman-servants", hash: item.hash, changes: [{ path: ["reflection"], value: "What does it mean to you that Jesus knew his name?" }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: true, written: true });
    expect(changedLines(before, await read(FILE))).toEqual([{ before: expect.stringContaining('"reflection":'), after: '      "reflection": "What does it mean to you that Jesus knew his name?",' }]);
  });

  it("refuse an edit that breaks the puzzle's own rules (a paraphrase that quotes the answer)", async () => {
    const item = (await getItem(root, "daily", "naaman-servants"))!;
    const paraphrase = item.fields.find((field) => field.path.join(".") === "content.paraphrase")!;
    const result = await saveItem(root, { type: "daily", id: "naaman-servants", hash: item.hash, changes: [{ path: paraphrase.path, value: "If the prophet had bid thee do some great thing." }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: false, errors: [expect.stringContaining("quotes the answer")] });
  });

  it("run the word-for-word verifier when a puzzle's verse changes", async () => {
    const item = (await getItem(root, "daily", "naaman-servants"))!;
    const verse = item.fields.find((field) => field.kind === "scripture" && field.path.at(-1) === "text")!;
    const before = await read(FILE);
    const request = { type: "daily", id: "naaman-servants", hash: item.hash, changes: [{ path: verse.path, value: `${verse.value} More.` }], unlockScripture: true };

    const failing = offlineVerifier("verse 9 differs from the original");
    expect(await saveItem(root, request, failing)).toMatchObject({ ok: false, errors: [expect.stringContaining("verse 9 differs from the original")] });
    expect(failing.verifySource).toHaveBeenCalledTimes(1);
    expect(await read(FILE)).toBe(before);

    const passing = offlineVerifier(null);
    expect(await saveItem(root, request, passing)).toMatchObject({ ok: true, written: true });
    expect(passing.verifySource).toHaveBeenCalledTimes(1);
  });
});

describe("puzzle packs (4.4)", () => {
  const FILE = "src/content/puzzle-packs/miracles-of-jesus.json";

  it("save a text edit to one pack puzzle", async () => {
    const item = (await getItem(root, "puzzle-packs", "miracles-of-jesus"))!;
    expect(item.reviewStatus).toBe("ai-draft");
    const field = item.fields.find((candidate) => candidate.path.join(".") === "puzzles.0.reflection")!;
    const before = await read(FILE);
    const result = await saveItem(root, { type: "puzzle-packs", id: "miracles-of-jesus", hash: item.hash, changes: [{ path: field.path, value: "What small thing could you ask Him about?" }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: true, written: true });
    expect(changedLines(before, await read(FILE))).toHaveLength(1);
  });

  it("Mark reviewed on a pack marks every puzzle in it; one puzzle can be marked on its own", async () => {
    const item = (await getItem(root, "puzzle-packs", "miracles-of-jesus"))!;
    const one = item.fields.find((field) => field.path.join(".") === "puzzles.2.reviewStatus")!;
    expect(one.kind).toBe("status");
    const single = await saveItem(root, { type: "puzzle-packs", id: "miracles-of-jesus", hash: item.hash, changes: [{ path: one.path, value: "ceo-reviewed" }] }, offlineVerifier());
    expect(single).toMatchObject({ ok: true, written: true });
    let data = JSON.parse(await read(FILE));
    expect(data.reviewStatus).toBe("ai-draft");
    expect(data.puzzles.map((p: { reviewStatus: string }) => p.reviewStatus)).toEqual(data.puzzles.map((_: unknown, index: number) => (index === 2 ? "ceo-reviewed" : "ai-draft")));

    const again = (await getItem(root, "puzzle-packs", "miracles-of-jesus"))!;
    expect(await saveItem(root, { type: "puzzle-packs", id: "miracles-of-jesus", hash: again.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] }, offlineVerifier())).toMatchObject({ ok: true, written: true });
    data = JSON.parse(await read(FILE));
    expect(data.reviewStatus).toBe("ceo-reviewed");
    expect(data.puzzles.every((p: { reviewStatus: string }) => p.reviewStatus === "ceo-reviewed")).toBe(true);
  });

  it("refuse an edit that makes a paraphrase quote the answer", async () => {
    const item = (await getItem(root, "puzzle-packs", "miracles-of-jesus"))!;
    const paraphrase = item.fields.find((field) => field.path.join(".") === "puzzles.1.content.paraphrase")!;
    const result = await saveItem(root, { type: "puzzle-packs", id: "miracles-of-jesus", hash: item.hash, changes: [{ path: paraphrase.path, value: "Jesus said, Lazarus, come forth." }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: false, errors: [expect.stringContaining("quotes the answer")] });
  });
});

describe("case files (4.4)", () => {
  it("save a text edit, checked with the rest of the study content", async () => {
    const item = (await getItem(root, "case-files", "why-parables"))!;
    expect(item.reviewStatus).toBe("ai-draft");
    const result = await saveItem(root, { type: "case-files", id: "why-parables", hash: item.hash, changes: [{ path: ["hook"], value: "He told stories about seeds and sheep. His disciples asked Him why." }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: true, written: true });
  });

  it("refuse a quotation that isn't in the case's passages", async () => {
    const item = (await getItem(root, "case-files", "why-parables"))!;
    const result = await saveItem(root, { type: "case-files", id: "why-parables", hash: item.hash, changes: [{ path: ["hook"], value: "Jesus said “parables are for everyone.”" }] }, offlineVerifier());
    expect(result).toMatchObject({ ok: false });
  });
});

describe("json-text", () => {
  it("replaces strings in place, escaping as JSON does", () => {
    const text = '{\n  "a": ["x", "y"],\n  "b": { "c": "old \\"quoted\\" — ok" },\n  "n": 1.5e3\n}\n';
    expect([...stringRanges(text).keys()]).toEqual(['["a",0]', '["a",1]', '["b","c"]']);
    const out = replaceStrings(text, [{ path: ["b", "c"], value: 'new "one"\n“curly”' }]);
    expect(out).toBe('{\n  "a": ["x", "y"],\n  "b": { "c": "new \\"one\\"\\n“curly”" },\n  "n": 1.5e3\n}\n');
    expect(() => replaceStrings(text, [{ path: ["n"], value: "x" }])).toThrow();
  });
});

describe("fields", () => {
  it("tells text from scripture and from ids", () => {
    expect(classifyField(["reviewStatus"], "ai-draft")).toBe("status");
    expect(classifyField(["steps", 0, "insight"], "Alma says…")).toBe("text");
    expect(classifyField(["sources", 0, "verses", 0, "text"], "And it came to pass")).toBe("scripture");
    expect(classifyField(["sources", 0, "id"], "alma-7-11")).toBe("fixed");
    expect(classifyField(["steps", 0, "activities", "easy", "chunks", 2, "text"], "I will arise")).toBe("scripture");
    expect(classifyField(["phrases", 0, "phrase"], "Jesus wept")).toBe("scripture");
    expect(classifyField(["steps", 0, "activities", "easy", "pairs", 0, "left"], "gives")).toBe("fixed");
    expect(classifyField(["steps", 0, "activities", "easy", "left", "label"], "Principle")).toBe("text");
    expect(classifyField(["steps", 0, "activities", "easy", "items", 0, "category"], "weakness")).toBe("fixed");
    expect(classifyField(["category"], "Doctrine of Christ")).toBe("text");
    expect(classifyField(["tags", 0], "faith")).toBe("fixed");
  });

  it("shows Verse detective and Groups of three wording, keeps their phrases as scripture and their ids fixed (4.5)", async () => {
    const { puzzles } = JSON.parse(await readFile(path.join(repo, "src/domain/daily/fixtures/puzzle-types.json"), "utf8")) as { puzzles: unknown[] };
    const kinds = (item: unknown) => Object.fromEntries(listFields(item).map((field) => [field.label, field.kind]));
    const detective = kinds(puzzles[0]);
    expect(detective["content › paraphrase"]).toBe("text");
    expect(detective["content › phrases › tidings › phrase"]).toBe("scripture");
    expect(detective["content › phrases › field › feedback"]).toBe("text");
    expect(classifyField(["answer", "phraseId"], "tidings")).toBe("fixed");
    const groups = kinds(puzzles[2]);
    expect(groups["content › tiles › gold › text"]).toBe("text");
    expect(groups["answer › groups › gifts › label"]).toBe("text");
    expect(Object.keys(groups).some((label) => label.includes("tileIds") || label.includes("sourceId"))).toBe(false);
    for (const puzzle of puzzles) expect(contentType("daily")!.schema.safeParse(puzzle).success).toBe(true);
  });

  it("labels fields by id where an element has one", () => {
    const fields = listFields({ id: "x", steps: [{ id: "first-step", insight: "…" }], sources: [{ id: "alma-7-11", verses: [{ number: 11, text: "And he shall go forth" }] }], ponder: ["?"] });
    expect(fields.map((field) => field.label)).toEqual(["steps › first-step › insight", "sources › alma-7-11 › verses › verse 11 › text", "ponder › 1"]);
  });
});

describe("the editor never ships", () => {
  it("finds editor files and editor code in a build folder", async () => {
    const out = path.join(root, "out");
    await mkdir(path.join(out, "_next"), { recursive: true });
    await writeFile(path.join(out, "index.html"), "<html>app</html>");
    expect(await editorFilesIn(out)).toEqual([]);
    await writeFile(path.join(out, "_next", "chunk.js"), `/* ${EDITOR_MARKER} */`);
    await writeFile(path.join(out, "editor.html"), "");
    expect(await editorFilesIn(out)).toHaveLength(2);
  });

  it("isn't imported by the app", async () => {
    expect(await appImportsOfEditor(path.join(repo, "src"))).toEqual([]);
  });

  it.skipIf(!existsSync(path.join(repo, "out")))("isn't in the static export in out/ (run after npm run build)", async () => {
    expect(await editorFilesIn(path.join(repo, "out"))).toEqual([]);
  });
});
