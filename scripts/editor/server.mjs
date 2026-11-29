#!/usr/bin/env node
/**
 * Gospel Labs content editor: a private page for the owner to read, rewrite, and mark content reviewed.
 *
 *   npm run editor                      # http://127.0.0.1:4100
 *   npm run editor -- --port 4200 --app http://localhost:3000
 *
 * Local only: it listens on 127.0.0.1, answers only requests addressed to that host, and is not part of the
 * app (nothing under src/ imports it, and `npm run build` checks out/ has none of it; see check-build.mjs).
 * It edits the JSON files in src/content/ and src/data/; review the result with `git diff`. It never commits.
 * Preview links open the running app (`npm run dev`, which also shows drafts).
 *
 * Marker for the build check: GL-CONTENT-EDITOR
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

// Check first: ts-hooks.mjs needs module.registerHooks, and the schemas need built-in type stripping.
if (!process.features.typescript) {
  console.error("The content editor needs Node 22.18 or newer (it loads the app's TypeScript schemas directly).");
  process.exit(1);
}
await import("./ts-hooks.mjs");

const { listItems, getItem, saveItem } = await import("./store.ts");
const { CONTENT_TYPES } = await import("./registry.ts");
const { REVIEW_STATUSES } = await import("../../src/domain/review-status.ts");

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
};
const HOST = "127.0.0.1";
const port = Number(arg("port", process.env.EDITOR_PORT ?? 4100));
const appUrl = String(arg("app", process.env.EDITOR_APP_URL ?? "http://localhost:3000")).replace(/\/$/, "");
const root = fileURLToPath(new URL("../../", import.meta.url));
const pageUrl = new URL("./page.html", import.meta.url);

const allowedHosts = new Set([`${HOST}:${port}`, `localhost:${port}`]);
const send = (res, status, body, type = "application/json; charset=utf-8") => {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
  res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
};

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 5_000_000) throw new Error("Request too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (req, res) => {
  try {
    // Only this machine, by name: refuses requests a web page might make through DNS rebinding.
    if (!allowedHosts.has(req.headers.host ?? "")) return send(res, 403, { error: "Local only" });
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

    if (req.method === "GET" && url.pathname === "/") {
      const page = await readFile(pageUrl, "utf8");
      res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'");
      return send(res, 200, page, "text/html; charset=utf-8");
    }
    if (req.method === "GET" && url.pathname === "/api/config") {
      return send(res, 200, { appUrl, types: CONTENT_TYPES.map(({ id, label }) => ({ id, label })), reviewStatuses: REVIEW_STATUSES });
    }
    if (req.method === "GET" && url.pathname === "/api/items") return send(res, 200, await listItems(root));
    if (req.method === "GET" && url.pathname === "/api/item") {
      const item = await getItem(root, url.searchParams.get("type") ?? "", url.searchParams.get("id") ?? "");
      return item ? send(res, 200, item) : send(res, 404, { error: "Not found" });
    }
    if (req.method === "POST" && url.pathname === "/api/save") {
      // Same-origin JSON only: another site can't post here without a preflight this server never answers.
      const origin = req.headers.origin;
      if (origin && !allowedHosts.has(origin.replace(/^http:\/\//, ""))) return send(res, 403, { error: "Local only" });
      if (!String(req.headers["content-type"]).startsWith("application/json")) return send(res, 415, { error: "JSON only" });
      const result = await saveItem(root, await readBody(req));
      if (result.ok && result.written) console.log(`saved  ${result.item.file}  (${result.item.type}/${result.item.id})`);
      return send(res, result.ok ? 200 : 422, result);
    }
    send(res, 404, { error: "Not found" });
  } catch (error) {
    console.error(error);
    send(res, 500, { ok: false, errors: [error instanceof Error ? error.message : String(error)] });
  }
});

server.listen(port, HOST, () => {
  console.log(`Gospel Labs content editor: http://${HOST}:${port}`);
  console.log(`Preview links open ${appUrl} (start it with npm run dev). Ctrl+C to stop.`);
});
