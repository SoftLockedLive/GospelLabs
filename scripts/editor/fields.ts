/**
 * Which string values in a content item the editor shows, and how:
 *   - text: wording the owner can rewrite (titles, intros, prompts, hints, explanations, questions…);
 *   - scripture: verse text and anything that must match it word for word (every field of a source,
 *     highlight chunks, key phrases, scriptural examples). Read-only until unlocked; a changed one is
 *     checked against the original before saving;
 *   - status: the item's top-level reviewStatus, and each puzzle's in a puzzle pack (puzzles.N.reviewStatus);
 *   - fixed: ids, references, and choices from a list (kind, relation, verdict…). Not shown: changing one
 *     would break links between items, so they're edited in the file.
 */
import { getAt, type JsonPath } from "./json-text";

export type FieldKind = "text" | "scripture" | "status" | "fixed";

/** Keys whose string values are ids, links, or choices from a fixed list. */
const FIXED_KEYS = new Set([
  "$schema",
  "id",
  "status",
  "reviewStatus",
  "format",
  "kind",
  "type",
  "relation",
  "url",
  "difficulty",
  "resumeAt",
  "phase",
  "method",
  "verdict",
  "match",
  "from",
  "to",
  "date",
  "sourceId",
  "attributeId",
  "conceptId",
  "passage",
  // Arrays of ids.
  "sourceIds",
  "passages",
  "correct",
  "solution",
  "alternatives",
  "concepts",
  "branchIds",
  "tags",
  "references",
  // Daily puzzles: the answer's option id and hidden word (the word must stay in its verse: edit it in the file),
  // Verse detective's answer phrase (4.5), and a Groups of three group's tiles, by id.
  "optionId",
  "word",
  "phraseId",
  "tileIds",
  // Escape rooms (4.10): how things link, and what opens each lock.
  "scene",
  "prop",
  "lockId",
  "after",
  "sequence",
]);

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const lastKey = (path: JsonPath): string | undefined => [...path].reverse().find((segment): segment is string => typeof segment === "string");

export function classifyField(path: JsonPath, value: string): FieldKind {
  if (path.length === 1 && path[0] === "reviewStatus") return "status";
  if (path.length === 3 && path[0] === "puzzles" && typeof path[1] === "number" && path[2] === "reviewStatus") return "status";
  const key = lastKey(path);
  // A source's id and kind are references; everything else in it is the verse text or what verifies it.
  if (path.includes("sources")) return key === "id" || key === "kind" ? "fixed" : "scripture";
  if (key && FIXED_KEYS.has(key)) return "fixed";
  // Evidence Connections pairs name their items by id (pairs.left / pairs.right); the sides' wording is under "label" and "items".
  if ((key === "left" || key === "right") && path.at(-1) === key && ID_PATTERN.test(value)) return "fixed";
  // A Sort item's category is an id; the question bank's category is a topic name the owner writes.
  if (key === "category" && path.includes("items")) return "fixed";
  // A daily puzzle's category (person, place, event, object) is a choice from a list.
  if (key === "category" && path[0] === "content") return "fixed";
  if (path.includes("chunks") || key === "phrase") return "scripture";
  const exampleAt = path.lastIndexOf("example");
  if (exampleAt >= 0 && path[exampleAt + 1] === "text") return "scripture";
  return "text";
}

export interface Field {
  path: (string | number)[];
  /** Where it is, readable: "steps › weakness-or-sin › insight". */
  label: string;
  value: string;
  kind: Exclude<FieldKind, "fixed">;
}

/** Every string in the item the editor shows, in file order. */
export function listFields(item: unknown): Field[] {
  const fields: Field[] = [];
  const walk = (node: unknown, path: (string | number)[]) => {
    if (typeof node === "string") {
      const kind = classifyField(path, node);
      if (kind !== "fixed") fields.push({ path, label: fieldLabel(item, path), value: node, kind });
    } else if (Array.isArray(node)) node.forEach((inner, index) => walk(inner, [...path, index]));
    else if (node && typeof node === "object") for (const [key, inner] of Object.entries(node)) walk(inner, [...path, key]);
  };
  walk(item, []);
  return fields;
}

/** A path as a person reads it: array positions become the element's id (or verse number) where it has one, else their position. */
export function fieldLabel(item: unknown, path: JsonPath): string {
  return path
    .map((segment, index) => {
      if (typeof segment === "string") return segment;
      const element = getAt(item, path.slice(0, index + 1));
      const { id, number } = (element && typeof element === "object" ? element : {}) as { id?: unknown; number?: unknown };
      if (typeof id === "string") return id;
      return typeof number === "number" ? `verse ${number}` : String(segment + 1);
    })
    .join(" › ");
}
