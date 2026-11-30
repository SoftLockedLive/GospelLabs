/**
 * The content types the editor knows. Each entry says where the files are, the schema ONE item is checked
 * with as written in its file (never a schema that adds computed fields, such as investigationSchema), the
 * field shown as its title, where it opens in the app, and which cross-file check runs before a save.
 *
 * Adding a type is one entry here: a folder of one-item files (`dir`) or one file with an array of items
 * (`file` + `itemsKey`).
 */
import type { z } from "zod";
import { puzzlePackSchema } from "../../src/domain/daily/packs";
import { DAILY_TYPE_LABELS, dailyPuzzleSchema } from "../../src/domain/daily/schema";
import { curatedQuestionSchema } from "../../src/domain/question-bank";
import { attributeSchema, caseFileSchema, connectSessionSchema, investigationContentSchema, passageSchema } from "../../src/domain/study/content-schema";

/** Checks that span files (unique ids, references between items, phrases in verses). See save.ts. */
export type CrossCheck = "study" | "question-bank" | "daily" | "puzzle-packs" | "none";

interface BaseType {
  id: string;
  /** Plural, as shown in the type filter. */
  label: string;
  /** Validates one item exactly as it's written in the file. */
  schema: z.ZodType;
  /** The item's field shown as its title. */
  titleField: string;
  /** The app path that shows the item (opened in the running app), or null. */
  preview: (item: { id: string }) => string | null;
  crossCheck: CrossCheck;
  /** True when items declare `sources` that quotations must come from (study content). */
  hasSources: boolean;
  /** The day the item goes live (YYYY-MM-DD, the learner's local date), for items that have one. */
  goLive?: (item: Record<string, unknown>) => string | null;
  /** A short name for what kind of item it is within its type ("Missing word"). */
  kind?: (item: Record<string, unknown>) => string | null;
}

/** One item per JSON file in a folder; the file name is the item's id. */
export interface DirType extends BaseType {
  dir: string;
}

/** One file holding an array of items under `itemsKey`, each with a unique `id`. */
export interface FileType extends BaseType {
  file: string;
  itemsKey: string;
}

export type ContentType = DirType | FileType;

export const isDirType = (type: ContentType): type is DirType => "dir" in type;

export const CONTENT_TYPES: readonly ContentType[] = [
  {
    id: "daily",
    label: "Daily puzzles",
    file: "src/content/daily/puzzles.json",
    itemsKey: "puzzles",
    // A superRefine with cross-source checks (clues never name the answer, the word is in its verse), not a transform.
    schema: dailyPuzzleSchema,
    titleField: "title",
    preview: (item) => `/daily?puzzle=${encodeURIComponent(item.id)}`,
    crossCheck: "daily",
    hasSources: true,
    // Each daily puzzle opens on its date (src/domain/daily/rotation.ts); the queue puts the soonest first.
    goLive: (item) => (typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : null),
    kind: (item) => DAILY_TYPE_LABELS[item.type as keyof typeof DAILY_TYPE_LABELS] ?? null,
  },
  {
    // 4.4: one pack per file. Each puzzle has its own reviewStatus (a status field); Mark reviewed on the pack sets them all.
    id: "puzzle-packs",
    label: "Puzzle packs",
    dir: "src/content/puzzle-packs",
    schema: puzzlePackSchema,
    titleField: "title",
    preview: (item) => `/study/puzzles?pack=${encodeURIComponent(item.id)}`,
    crossCheck: "puzzle-packs",
    hasSources: true,
  },
  {
    id: "connect",
    label: "Connect sessions",
    file: "src/content/connect/sessions.json",
    itemsKey: "sessions",
    schema: connectSessionSchema,
    titleField: "title",
    preview: (item) => `/connect?session=${encodeURIComponent(item.id)}`,
    crossCheck: "study",
    hasSources: true,
  },
  {
    id: "investigations",
    label: "Investigations",
    dir: "src/content/investigations",
    schema: investigationContentSchema,
    titleField: "title",
    preview: (item) => `/investigate/${item.id}`,
    crossCheck: "study",
    hasSources: true,
  },
  {
    id: "attributes",
    label: "Attributes",
    dir: "src/content/attributes",
    schema: attributeSchema,
    titleField: "name",
    preview: (item) => `/character/${item.id}`,
    crossCheck: "study",
    hasSources: true,
  },
  {
    id: "passages",
    label: "Passages",
    dir: "src/content/passages",
    schema: passageSchema,
    titleField: "title",
    preview: (item) => `/explore/${item.id}`,
    crossCheck: "study",
    hasSources: true,
  },
  {
    id: "case-files",
    label: "Case files",
    dir: "src/content/case-files",
    schema: caseFileSchema,
    titleField: "title",
    preview: (item) => `/study/cases/${item.id}`,
    crossCheck: "study",
    hasSources: true,
  },
  {
    id: "questions",
    label: "Questions",
    file: "src/data/question-bank.json",
    itemsKey: "questions",
    schema: curatedQuestionSchema,
    titleField: "question",
    preview: (item) => `/questions/${item.id}`,
    crossCheck: "question-bank",
    hasSources: false,
  },
];

export const contentType = (id: string): ContentType | undefined => CONTENT_TYPES.find((type) => type.id === id);
