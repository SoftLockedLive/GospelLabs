/**
 * Lets plain Node (22.18+ strips TypeScript types itself) load the app's TypeScript schemas the way the
 * bundler does: import paths without an extension resolve to `.ts` or `/index.ts`, and `@/` means src/.
 * Used only by the content editor; no build step or extra dependency.
 */
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const src = new URL("../../src/", import.meta.url);
const isFile = (url) => existsSync(fileURLToPath(url)) && statSync(fileURLToPath(url)).isFile();

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = specifier.startsWith("@/") ? new URL(specifier.slice(2), src).href : specifier;
    const local = target.startsWith(".") || target.startsWith("file:");
    if (local && !/\.(?:[cm]?[jt]s|json)$/.test(target)) {
      const base = new URL(target, context.parentURL);
      for (const suffix of [".ts", "/index.ts"]) {
        const candidate = new URL(base.href + suffix);
        if (isFile(candidate)) return nextResolve(candidate.href, context);
      }
    }
    return nextResolve(target, context);
  },
  load(url, context, nextLoad) {
    // The app's .ts files are ES modules; say so, so Node doesn't guess (and warn) each time.
    if (url.startsWith("file:") && url.endsWith(".ts")) return nextLoad(url, { ...context, format: "module-typescript" });
    return nextLoad(url, context);
  },
});
