/**
 * Reading and saving content items for the local editor. A save:
 *   1. applies the changed text values to a copy of the item (only fields the editor shows; scripture
 *      fields only when unlocked) and refuses if the item changed on disk since it was opened;
 *   2. validates the item with its file-format schema (registry.ts);
 *   3. runs the cross-file checks the build runs (content-registry.ts or the question bank), reporting only
 *      problems this edit introduces;
 *   4. when a scripture field changed, checks the item word for word against the originals (verify-content.mjs:
 *      every changed source, and every quotation in the item); new quotations in other text are checked too;
 *   5. writes only the changed characters (json-text.ts), via a temporary file and a rename.
 * Any failure returns the errors and writes nothing. The editor never runs git.
 */
import { createHash } from "node:crypto";
import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { checkDailyContent } from "../../src/domain/daily/content-checks";
import { checkPuzzlePacks } from "../../src/domain/daily/packs";
import { formatQuestionBankIssues, parseQuestionBank } from "../../src/domain/question-bank";
import { REVIEW_STATUSES, type ReviewStatus } from "../../src/domain/review-status";
import { buildContentRegistry, isPlaceholder } from "../../src/domain/study/content-registry";
import * as verifyContent from "../lib/verify-content.mjs";
import { classifyField, fieldLabel, listFields, type Field } from "./fields";
import { getAt, replaceStrings, setAt, type JsonPath } from "./json-text";
import { CONTENT_TYPES, contentType, isDirType, type ContentType } from "./registry";

type Item = Record<string, unknown> & { id: string };

/** How a save checks words against the originals. Tests pass a stand-in; the default fetches the sources. */
export interface Verifier {
  /**
   * The problem with a source (link, label, verses, excerpt), or null. A source it can't check (a host other
   * than the Church's or BYU Speeches) is added to `manual`; the save refuses it.
   */
  verifySource(source: unknown, manual: string[]): Promise<string | null>;
  /** The text quotations may come from: the stored verses and excerpt, plus the original page unless offline. */
  sourceText(source: unknown, options: { offline: boolean }): Promise<string>;
}

export const networkVerifier: Verifier = {
  verifySource: (source, manual) => verifyContent.verifySource(source, manual),
  sourceText: (source, options) => verifyContent.sourceText(source, options),
};

export interface ItemSummary {
  type: string;
  typeLabel: string;
  id: string;
  file: string;
  title: string;
  status: string | null;
  reviewStatus: ReviewStatus;
  preview: string | null;
  /** The day it goes live (YYYY-MM-DD, learners' local date) for dated items (daily puzzles), else null. */
  goLive: string | null;
  /** What kind of item within its type ("Missing word"), or null. */
  kind: string | null;
  /** Fingerprint of the item as read; a save sends it back so it never overwrites a newer edit. */
  hash: string;
}

export interface ItemDetail extends ItemSummary {
  fields: Field[];
}

export interface Change {
  path: (string | number)[];
  value: string;
}

export interface SaveRequest {
  type: string;
  id: string;
  /** The item's hash when it was opened. */
  hash: string;
  changes: Change[];
  /** Scripture fields may be changed only when the owner unlocked them. */
  unlockScripture?: boolean;
}

export type SaveResult = { ok: true; written: boolean; item: ItemSummary } | { ok: false; errors: string[] };

/** An item's fingerprint: the same JSON gives the same hash (deployed.ts compares items at the live commit with it). */
export const itemHash = (item: unknown) => createHash("sha256").update(JSON.stringify(item)).digest("hex").slice(0, 16);

interface Located {
  type: ContentType;
  /** Repository-relative path of the file. */
  file: string;
  text: string;
  data: unknown;
  /** Where the item sits in the file: [] for one-item files, [itemsKey, index] otherwise. */
  itemPath: (string | number)[];
  item: Item;
}

async function readJson(root: string, file: string) {
  const text = await readFile(path.join(root, file), "utf8");
  return { text, data: JSON.parse(text) as unknown };
}

async function jsonFiles(root: string, dir: string): Promise<string[]> {
  const names = (await readdir(path.join(root, dir))).filter((name) => name.endsWith(".json")).sort();
  return names.map((name) => `${dir}/${name}`);
}

/** Every item of a type, located in its file. */
async function locateAll(root: string, type: ContentType): Promise<Located[]> {
  if (isDirType(type)) {
    const located: Located[] = [];
    for (const file of await jsonFiles(root, type.dir)) {
      const { text, data } = await readJson(root, file);
      if (isPlaceholder(data)) continue;
      located.push({ type, file, text, data, itemPath: [], item: data as Item });
    }
    return located;
  }
  const { text, data } = await readJson(root, type.file);
  const items = getAt(data, [type.itemsKey]);
  if (!Array.isArray(items)) throw new Error(`${type.file} has no "${type.itemsKey}" list`);
  return items.map((item, index) => ({ type, file: type.file, text, data, itemPath: [type.itemsKey, index], item: item as Item }));
}

async function locate(root: string, typeId: string, id: string): Promise<Located | undefined> {
  const type = contentType(typeId);
  if (!type) return undefined;
  if (isDirType(type)) {
    const file = `${type.dir}/${id}.json`;
    if (!/^[a-z0-9-]+$/.test(id)) return undefined;
    try {
      const { text, data } = await readJson(root, file);
      return { type, file, text, data, itemPath: [], item: data as Item };
    } catch {
      return undefined;
    }
  }
  return (await locateAll(root, type)).find((located) => located.item.id === id);
}

function summarize({ type, file, item }: Located): ItemSummary {
  const title = item[type.titleField];
  return {
    type: type.id,
    typeLabel: type.label,
    id: item.id,
    file,
    title: typeof title === "string" ? title : item.id,
    status: typeof item.status === "string" ? item.status : null,
    reviewStatus: item.reviewStatus as ReviewStatus,
    preview: type.preview(item),
    goLive: type.goLive?.(item) ?? null,
    kind: type.kind?.(item) ?? null,
    hash: itemHash(item),
  };
}

/** Every item of every type, in registry order. */
export async function listItems(root: string): Promise<ItemSummary[]> {
  const all: ItemSummary[] = [];
  for (const type of CONTENT_TYPES) for (const located of await locateAll(root, type)) all.push(summarize(located));
  return all;
}

export async function getItem(root: string, typeId: string, id: string): Promise<ItemDetail | undefined> {
  const located = await locate(root, typeId, id);
  return located && { ...summarize(located), fields: listFields(located.item) };
}

// --- Validation -------------------------------------------------------------------

function schemaErrors(schema: z.ZodType, item: unknown): string[] {
  const result = schema.safeParse(item);
  if (result.success) return [];
  return result.error.issues.map((issue) => {
    const where = issue.path.length ? fieldLabel(item, issue.path as JsonPath) : "item";
    return `${where}: ${issue.message}`;
  });
}

/** Problems found by the build's cross-file checks, with `override` standing in for that file's contents. */
async function crossCheckIssues(root: string, type: ContentType, override?: { file: string; data: unknown }): Promise<string[]> {
  const read = async (file: string) => (override && override.file === file ? override.data : (await readJson(root, file)).data);
  if (type.crossCheck === "question-bank" && !isDirType(type)) {
    const { issues } = parseQuestionBank(await read(type.file));
    return issues.length ? formatQuestionBankIssues(issues).split("\n").map((line) => line.replace(/^\s*•\s*/, "")) : [];
  }
  if (type.crossCheck !== "study" && type.crossCheck !== "daily" && type.crossCheck !== "puzzle-packs") return [];
  const group = async (dir: string) => {
    const files: Record<string, unknown> = {};
    for (const file of await jsonFiles(root, dir)) files[path.basename(file, ".json")] = await read(file);
    return files;
  };
  const { registry, issues } = buildContentRegistry({
    concepts: await read("src/content/concepts.json"),
    investigations: await group("src/content/investigations"),
    attributes: await group("src/content/attributes"),
    passages: await group("src/content/passages"),
    connect: await read("src/content/connect/sessions.json"),
    caseFiles: await group("src/content/case-files"),
  });
  if (type.crossCheck === "study") return issues.map((issue) => `${issue.file}: ${issue.message}`);
  // Daily puzzles: the build's whole-file checks (src/lib/daily-content.ts), against what learners can open.
  const ready = (items: readonly { id: string; status: string }[]) => new Set(items.filter((item) => item.status === "ready").map((item) => item.id));
  const context = {
    passages: ready(registry.passages),
    sessions: ready(registry.connectSessions),
    concepts: new Set(registry.concepts.keys()),
    sources: registry.sources,
  };
  const daily = checkDailyContent(await read("src/content/daily/puzzles.json"), await read("src/content/daily/schedule.json"), context);
  if (type.crossCheck === "daily") return daily.issues;
  // Packs are checked against the daily puzzles' answers; with those unreadable, report why instead of passing.
  if (!daily.content) return daily.issues;
  // Puzzle packs (4.4): the build's checks (src/lib/puzzle-packs.ts), against the daily puzzles as they are on disk.
  return checkPuzzlePacks(await group("src/content/puzzle-packs"), daily.content?.puzzles ?? [], context).issues;
}

/** Sources the item's quotations may come from: every source declared in its file (as `verify:study` does). */
function declaredSources(located: Located, data: unknown): unknown[] {
  const items = located.itemPath.length ? (getAt(data, [located.itemPath[0]]) as unknown[]) : [data];
  return items.flatMap((item) => ((item as { sources?: unknown[] }).sources ?? []) as unknown[]);
}

async function quotationErrors(verifier: Verifier, sources: unknown[], quotations: { path: string; quotation: string }[]): Promise<string[]> {
  if (!quotations.length) return [];
  const gather = (offline: boolean) => Promise.all(sources.map((source) => verifier.sourceText(source, { offline }))).then((parts) => parts.join("\n"));
  const inStored = verifyContent.quotationFinder(await gather(true));
  const missing = quotations.filter(({ quotation }) => !inStored(quotation));
  if (!missing.length) return [];
  let inOriginals: (quotation: string) => boolean;
  try {
    inOriginals = verifyContent.quotationFinder(await gather(false));
  } catch (error) {
    return [`Couldn't reach the original sources to check ${missing.length === 1 ? "a quotation" : `${missing.length} quotations`} (${error instanceof Error ? error.message : String(error)}). Check your connection and save again.`];
  }
  return missing
    .filter(({ quotation }) => !inOriginals(quotation))
    .map(({ path: where, quotation }) => `${where || "item"}: “${quotation}” isn't word for word in the sources this file cites`);
}

// --- Save -----------------------------------------------------------------------------

/**
 * Saves run one at a time: a save reads its file, checks for a while (network), then writes. Two saves to
 * items in the same file (sessions.json, question-bank.json) must not both write the text they read.
 */
let saveQueue: Promise<unknown> = Promise.resolve();

export function saveItem(root: string, request: SaveRequest, verifier: Verifier = networkVerifier): Promise<SaveResult> {
  return inSaveQueue(() => saveNow(root, request, verifier));
}

/** Runs a write after every save before it has finished (art.ts's painting saves share the queue). */
export function inSaveQueue<T>(task: () => Promise<T>): Promise<T> {
  const run = saveQueue.then(task);
  saveQueue = run.catch(() => undefined);
  return run;
}

async function saveNow(root: string, request: SaveRequest, verifier: Verifier): Promise<SaveResult> {
  const located = await locate(root, request.type, request.id);
  if (!located) return { ok: false, errors: [`No ${request.type} item "${request.id}"`] };
  const { type, item } = located;
  if (itemHash(item) !== request.hash) {
    return { ok: false, errors: ["This item changed on disk since you opened it (another save, or an edit in the file). Reload it and make your change again."] };
  }

  // 1. Apply the changes to a copy.
  const errors: string[] = [];
  const candidate = structuredClone(item);
  const changes = request.changes.filter((change) => getAt(item, change.path) !== change.value);
  // A puzzle pack's review status covers its puzzles: Mark reviewed on the pack sets each puzzle too,
  // unless the request sets that puzzle itself.
  const packStatus = request.changes.find((change) => change.path.length === 1 && change.path[0] === "reviewStatus");
  const puzzles = (item as { puzzles?: unknown }).puzzles;
  if (packStatus && Array.isArray(puzzles)) {
    puzzles.forEach((puzzle, index) => {
      const path = ["puzzles", index, "reviewStatus"];
      const own = request.changes.some((change) => change.path.join(".") === path.join("."));
      if (!own && (puzzle as { reviewStatus?: unknown }).reviewStatus !== packStatus.value) changes.push({ path, value: packStatus.value });
    });
  }
  let scriptureChanged = false;
  for (const change of changes) {
    const current = getAt(item, change.path);
    const where = fieldLabel(item, change.path);
    if (typeof current !== "string" || typeof change.value !== "string") {
      errors.push(`${where}: only existing text can be changed here; edit the file for anything else`);
      continue;
    }
    const kind = classifyField(change.path, current);
    if (kind === "fixed") errors.push(`${where}: ids, links, and fixed choices are edited in the file, not here`);
    else if (kind === "status" && !(REVIEW_STATUSES as readonly string[]).includes(change.value)) errors.push(`${where}: must be one of ${REVIEW_STATUSES.join(", ")}`);
    else if (kind === "scripture" && !request.unlockScripture) errors.push(`${where}: scripture fields are locked; unlock them to change verse text`);
    else {
      if (kind === "scripture") scriptureChanged = true;
      setAt(candidate, change.path, change.value);
    }
  }
  if (errors.length) return { ok: false, errors };
  if (!changes.length) return { ok: true, written: false, item: summarize(located) };

  // 2. The item's own schema, exactly as written in the file.
  const schemaProblems = schemaErrors(type.schema, candidate);
  if (schemaProblems.length) return { ok: false, errors: schemaProblems };

  // 3. Cross-file checks: only problems this edit introduces.
  const fullPath = (change: Change) => [...located.itemPath, ...change.path];
  const newData = structuredClone(located.data);
  for (const change of changes) setAt(newData, fullPath(change), change.value);
  const before = new Set(await crossCheckIssues(root, type));
  const introduced = (await crossCheckIssues(root, type, { file: located.file, data: newData })).filter((issue) => !before.has(issue));
  if (introduced.length) return { ok: false, errors: introduced };

  // 4. Word for word against the originals.
  if (type.hasSources) {
    const verifyErrors: string[] = [];
    if (scriptureChanged) {
      const changedSources = new Set(changes.filter((change) => change.path[0] === "sources").map((change) => change.path[1] as number));
      for (const index of changedSources) {
        const source = getAt(candidate, ["sources", index]) as { id?: string; label?: string };
        let problem: string | null;
        const manual: string[] = [];
        try {
          problem = await verifier.verifySource(source, manual);
          // Refuse what can't be checked rather than save unverified words.
          if (!problem && manual.length) problem = "this source's host can't be checked automatically, so it can't be changed here; edit the file and check it by hand";
        } catch (error) {
          problem = `couldn't reach the original to check it (${error instanceof Error ? error.message : String(error)})`;
        }
        if (problem) verifyErrors.push(`sources › ${source.id ?? index + 1} (${source.label ?? ""}): ${problem}`);
      }
    }
    // A scripture change re-checks every quotation in the item; otherwise only quotations the edit adds.
    const quotations = scriptureChanged
      ? (verifyContent.quotationsIn(candidate) as { path: string; quotation: string }[])
      : changes.flatMap((change) => {
          const old = new Set((verifyContent.quotationsIn(getAt(item, change.path)) as { quotation: string }[]).map((q) => q.quotation));
          return (verifyContent.quotationsIn(change.value) as { quotation: string }[])
            .filter((q) => !old.has(q.quotation))
            .map((q) => ({ path: fieldLabel(item, change.path), quotation: q.quotation }));
        });
    verifyErrors.push(...(await quotationErrors(verifier, declaredSources(located, newData), quotations)));
    if (verifyErrors.length) return { ok: false, errors: verifyErrors };
  }

  // 5. Write only the changed characters.
  let text: string;
  try {
    text = replaceStrings(
      located.text,
      changes.map((change) => ({ path: fullPath(change), value: change.value })),
    );
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)] };
  }
  const target = path.join(root, located.file);
  // Last guard: the file must still be exactly what this save read (another program may have written it).
  if ((await readFile(target, "utf8")) !== located.text) {
    return { ok: false, errors: [`${located.file} changed on disk while this save was being checked. Reload the item and make your change again.`] };
  }
  const temporary = `${target}.editor-${process.pid}.tmp`;
  await writeFile(temporary, text, "utf8");
  await rename(temporary, target);
  return { ok: true, written: true, item: summarize({ ...located, text, data: newData, item: candidate }) };
}
