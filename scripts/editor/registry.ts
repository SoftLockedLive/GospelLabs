/**
 * The content types the editor knows. Each entry says where the files are, the schema ONE item is checked
 * with as written in its file (never a schema that adds computed fields, such as investigationSchema), the
 * field shown as its title, where it opens in the app, and which cross-file check runs before a save.
 *
 * Adding a type is one entry here: a folder of one-item files (`dir`) or one file with an array of items
 * (`file` + `itemsKey`).
 */
import type { z } from "zod";
import { curatedQuestionSchema } from "../../src/domain/question-bank";
import { attributeSchema, connectSessionSchema, investigationContentSchema, passageSchema } from "../../src/domain/study/content-schema";

/** Checks that span files (unique ids, references between items, phrases in verses). See save.ts. */
export type CrossCheck = "study" | "question-bank" | "none";
// TODO(daily-puzzle): add "daily" (see the TODO entry in CONTENT_TYPES).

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
  // TODO(daily-puzzle): add daily puzzles once hq/daily-puzzle is merged (src/content/daily/ isn't on this
  // branch yet). On that branch the entry is:
  //   { id: "daily", label: "Daily puzzles", file: "src/content/daily/puzzles.json", itemsKey: "puzzles",
  //     schema: dailyPuzzleSchema /* src/domain/daily/schema.ts; check it's the file format, not a transform */,
  //     titleField: "title", preview: () => "/daily", crossCheck: "daily", hasSources: true }
  // Puzzles declare `sources` with verse text (schema.ts), so hasSources is true: declaredSources() in
  // store.ts already reads each item's `sources`, so quotations and unlocked verses get checked. The
  // cross-check needs a new "daily" kind that runs dailyPuzzleSchema (a superRefine with cross-source
  // checks, not a transform) and the file-level dailyContentSchema / schedule checks over the whole file.
  // fields.ts may need puzzle-specific id keys (content.sourceId is already fixed).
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
