/**
 * Edits string values inside a JSON file's text without reformatting anything else, so a save changes
 * only the characters that changed: indentation, key order, inline arrays, and the final newline all stay
 * as they were, and `git diff` shows just the edit.
 */

export type JsonPath = readonly (string | number)[];

const pathKey = (path: JsonPath) => JSON.stringify(path);

/**
 * The [start, end) offsets of every string value in a JSON text, keyed by its path. Throws on text that
 * isn't valid JSON (callers parse it with JSON.parse first, so this only guards against surprises).
 */
export function stringRanges(text: string): Map<string, [number, number]> {
  return scan(text).strings;
}

/** An object in a JSON text: where its braces are and where each member starts (its key) and ends (its value). */
interface ObjectRange {
  open: number;
  close: number;
  members: { key: string; start: number; end: number }[];
}

function scan(text: string): { strings: Map<string, [number, number]>; objects: Map<string, ObjectRange> } {
  const ranges = new Map<string, [number, number]>();
  const objects = new Map<string, ObjectRange>();
  let i = 0;

  const fail = (what: string): never => {
    throw new Error(`Unexpected JSON at offset ${i}: ${what}`);
  };
  const skipSpace = () => {
    while (i < text.length && /\s/.test(text[i])) i++;
  };
  const readString = (): [number, number] => {
    const start = i;
    if (text[i] !== '"') fail("expected a string");
    i++;
    while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    if (i >= text.length) fail("unterminated string");
    i++;
    return [start, i];
  };
  const value = (path: (string | number)[]) => {
    skipSpace();
    const c = text[i];
    if (c === '"') {
      ranges.set(pathKey(path), readString());
    } else if (c === "{") {
      const object: ObjectRange = { open: i, close: -1, members: [] };
      objects.set(pathKey(path), object);
      i++;
      skipSpace();
      if (text[i] === "}") return void (object.close = i++);
      for (;;) {
        skipSpace();
        const [ks, ke] = readString();
        const key = JSON.parse(text.slice(ks, ke)) as string;
        skipSpace();
        if (text[i] !== ":") fail("expected ':'");
        i++;
        value([...path, key]);
        object.members.push({ key, start: ks, end: i });
        skipSpace();
        if (text[i] === ",") i++;
        else if (text[i] === "}") return void (object.close = i++);
        else fail("expected ',' or '}'");
      }
    } else if (c === "[") {
      i++;
      skipSpace();
      if (text[i] === "]") return void i++;
      for (let index = 0; ; index++) {
        value([...path, index]);
        skipSpace();
        if (text[i] === ",") i++;
        else if (text[i] === "]") return void i++;
        else fail("expected ',' or ']'");
      }
    } else {
      const m = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i, i + 40));
      if (!m) fail("expected a value");
      i += m![0].length;
    }
  };

  value([]);
  return { strings: ranges, objects };
}

export interface StringEdit {
  path: JsonPath;
  value: string;
}

/**
 * Replaces string values in JSON text, leaving every other character as it was. Each path must point at an
 * existing string value. The result is checked to parse to exactly the expected value.
 */
export function replaceStrings(text: string, edits: readonly StringEdit[]): string {
  const ranges = stringRanges(text);
  const expected = JSON.parse(text) as unknown;
  const located = edits.map((edit) => {
    const range = ranges.get(pathKey(edit.path));
    if (!range) throw new Error(`No text value at ${edit.path.join(".")}`);
    setAt(expected, edit.path, edit.value);
    return { range, value: edit.value };
  });
  located.sort((a, b) => b.range[0] - a.range[0]);
  let out = text;
  for (const { range, value } of located) out = out.slice(0, range[0]) + JSON.stringify(value) + out.slice(range[1]);
  return readsBackAs(out, expected);
}

/** Checks that edited text parses to exactly `expected`; the last guard before anything is written. */
function readsBackAs(out: string, expected: unknown): string {
  if (JSON.stringify(JSON.parse(out)) !== JSON.stringify(expected)) throw new Error("The edited file doesn't read back as expected; nothing was written");
  return out;
}

/** The object at `objectPath` in a JSON text, or an error naming it. */
function objectAt(text: string, objectPath: JsonPath): ObjectRange {
  const object = scan(text).objects.get(pathKey(objectPath));
  if (!object) throw new Error(`No object at ${objectPath.join(".") || "the top level"}`);
  return object;
}

/**
 * Sets `key` to the string `value` in the object at `objectPath`, leaving every other character as it was: an
 * existing key's value is replaced in place; a new key is added after the last member, on its own line with
 * the same indentation (or inline, if the members share a line).
 */
export function setObjectString(text: string, objectPath: JsonPath, key: string, value: string): string {
  const expected = JSON.parse(text) as unknown;
  const parent = getAt(expected, objectPath);
  if (!parent || typeof parent !== "object" || Array.isArray(parent)) throw new Error(`No object at ${objectPath.join(".")}`);
  const current = Object.hasOwn(parent, key) ? (parent as Record<string, unknown>)[key] : undefined;
  if (current !== undefined && typeof current !== "string") throw new Error(`${[...objectPath, key].join(".")} isn't text`);
  if (typeof current === "string") return replaceStrings(text, [{ path: [...objectPath, key], value }]);
  (parent as Record<string, unknown>)[key] = value;
  const object = objectAt(text, objectPath);
  const member = `${JSON.stringify(key)}: ${JSON.stringify(value)}`;
  const last = object.members.at(-1);
  let out: string;
  if (!last) {
    // An empty object: lay it out as the file's other objects are, on its own lines.
    const lineStart = text.lastIndexOf("\n", object.open) + 1;
    const indent = /^[ \t]*/.exec(text.slice(lineStart))![0];
    out = `${text.slice(0, object.open + 1)}\n${indent}  ${member}\n${indent}${text.slice(object.close)}`;
  } else {
    // The whitespace before the last member (its line break and indentation) goes before the new one too.
    const before = object.members.length > 1 ? object.members.at(-2)!.end : object.open + 1;
    const gap = /\s*$/.exec(text.slice(before, last.start).replace(/^\s*,/, ""))![0] || " ";
    out = `${text.slice(0, last.end)},${gap}${member}${text.slice(last.end)}`;
  }
  return readsBackAs(out, expected);
}

/** Removes `key` (and its comma) from the object at `objectPath`, leaving every other character as it was. */
export function removeObjectKey(text: string, objectPath: JsonPath, key: string): string {
  const expected = JSON.parse(text) as unknown;
  const parent = getAt(expected, objectPath);
  if (!parent || typeof parent !== "object" || Array.isArray(parent)) throw new Error(`No object at ${objectPath.join(".")}`);
  if (!Object.hasOwn(parent, key)) return text;
  delete (parent as Record<string, unknown>)[key];
  const { open, close, members } = objectAt(text, objectPath);
  const index = members.findIndex((member) => member.key === key);
  let out: string;
  if (members.length === 1) out = text.slice(0, open + 1) + text.slice(close);
  // Not the first: from the end of the one before (its comma, the line break) to the end of this one.
  else if (index > 0) out = text.slice(0, members[index - 1].end) + text.slice(members[index].end);
  // The first of several: from its key to the next member's key.
  else out = text.slice(0, members[0].start) + text.slice(members[1].start);
  return readsBackAs(out, expected);
}

/** The value at a path, or undefined. */
export function getAt(root: unknown, path: JsonPath): unknown {
  let node = root;
  for (const segment of path) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string | number, unknown>)[segment];
  }
  return node;
}

/** Sets the value at an existing path (mutates). */
export function setAt(root: unknown, path: JsonPath, value: unknown): void {
  if (!path.length) throw new Error("Can't replace the whole file");
  const parent = getAt(root, path.slice(0, -1));
  if (parent === null || typeof parent !== "object") throw new Error(`No value at ${path.join(".")}`);
  (parent as Record<string | number, unknown>)[path[path.length - 1]] = value;
}
