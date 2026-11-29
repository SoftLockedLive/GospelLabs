#!/usr/bin/env node
/**
 * Proves the content editor never ships: the static export in out/ must contain no editor file (no path
 * with "editor" in it) and no file carrying the editor's marker, and nothing in src/ may import the editor.
 * Runs after every `npm run build` (the "postbuild" script, so `npm run deploy` runs it too) and in Vitest.
 *
 *   node scripts/editor/check-build.mjs [outDir]
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The marker is assembled here so this file never matches its own search. */
export const EDITOR_MARKER = ["GL", "CONTENT", "EDITOR"].join("-");

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

/** Problems found in a build directory: editor files that would be deployed. */
export async function editorFilesIn(outDir) {
  const problems = [];
  for await (const file of walk(outDir)) {
    const relative = path.relative(outDir, file);
    if (/editor/i.test(relative)) problems.push(`${relative}: editor file in the build`);
    else if ((await readFile(file)).includes(EDITOR_MARKER)) problems.push(`${relative}: contains editor code`);
  }
  return problems;
}

/** Files under src/ that import the editor (which would pull it into the app). */
export async function appImportsOfEditor(srcDir) {
  const problems = [];
  for await (const file of walk(srcDir)) {
    if (!/\.(?:[cm]?[jt]sx?)$/.test(file)) continue;
    const text = await readFile(file, "utf8");
    if (/from\s+["'][^"']*scripts\/editor|import\(\s*["'][^"']*scripts\/editor/.test(text)) problems.push(`${path.relative(srcDir, file)}: imports scripts/editor`);
  }
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const outDir = path.resolve(process.argv[2] ?? path.join(root, "out"));
  const problems = [...(await editorFilesIn(outDir)), ...(await appImportsOfEditor(path.join(root, "src")))];
  if (problems.length) {
    console.error(`The content editor must never ship, but:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`Build check: no content editor files in ${path.relative(root, outDir) || outDir}.`);
}
