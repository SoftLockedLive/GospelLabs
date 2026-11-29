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
  const ranges = new Map<string, [number, number]>();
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
      i++;
      skipSpace();
      if (text[i] === "}") return void i++;
      for (;;) {
        skipSpace();
        const [ks, ke] = readString();
        const key = JSON.parse(text.slice(ks, ke)) as string;
        skipSpace();
        if (text[i] !== ":") fail("expected ':'");
        i++;
        value([...path, key]);
        skipSpace();
        if (text[i] === ",") i++;
        else if (text[i] === "}") return void i++;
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
  return ranges;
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
  if (JSON.stringify(JSON.parse(out)) !== JSON.stringify(expected)) throw new Error("The edited file doesn't read back as expected; nothing was written");
  return out;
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
