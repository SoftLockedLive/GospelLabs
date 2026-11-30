#!/usr/bin/env node
/**
 * Gospel Labs content editor: a private page for the owner to read, rewrite, and mark content reviewed.
 *
 *   npm run editor                      # http://127.0.0.1:4100
 *   npm run editor -- --port 4200 --app http://localhost:3000
 *   npm run editor -- --live-url https://gospellabs-test.softlockedlive.com/version.json
 *
 * Local only by default: it listens on 127.0.0.1, answers only requests addressed to that host, and is not
 * part of the app (nothing under src/ imports it, and `npm run build` checks out/ has none of it; see
 * check-build.mjs). It edits the JSON files in src/content/ and src/data/; review the result with `git diff`.
 * It never commits. Preview links open the running app (`npm run dev`, which also shows drafts).
 *
 * Hosted mode (behind Caddy + Authelia, committing each save) is a separate, explicit mode; see HOSTING.md:
 *
 *   EDITOR_USERS=softlocked npm run editor -- --hosted --host editor.softlockedlive.com --listen unix:/run/editor/api.sock
 *
 * Marker for the build check: GL-CONTENT-EDITOR
 */
import { rmSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

// Check first: ts-hooks.mjs needs module.registerHooks, and the schemas need built-in type stripping.
if (!process.features.typescript) {
  console.error("The content editor needs Node 22.18 or newer (it loads the app's TypeScript schemas directly).");
  process.exit(1);
}
await import("./ts-hooks.mjs");

const editor = await import("./app.ts");

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
};
const fail = (message) => {
  console.error(`Content editor: ${message}`);
  process.exit(1);
};
const root = fileURLToPath(new URL("../../", import.meta.url));
const env = process.env;
const hosted = process.argv.includes("--hosted") || env.EDITOR_MODE === "hosted";
// Both modes: the live app's /version.json, for which content is live (scripts/editor/deployed.ts).
const liveUrl = String(arg("live-url", env.EDITOR_LIVE_URL || editor.DEFAULT_LIVE_URL)).trim();
if (!/^https?:\/\/[^\s]+$/.test(liveUrl)) fail(`--live-url must be an http(s) URL (got "${liveUrl}")`);

if (!hosted) {
  for (const flag of ["host", "listen", "branch"]) if (process.argv.includes(`--${flag}`)) fail(`--${flag} is for hosted mode only (add --hosted; see scripts/editor/HOSTING.md)`);
  const port = Number(arg("port", env.EDITOR_PORT ?? 4100));
  const appUrl = String(arg("app", env.EDITOR_APP_URL ?? "http://localhost:3000")).replace(/\/$/, "");
  const server = createServer(editor.createEditorHandler({ mode: "local", root, port, appUrl, liveUrl }));
  server.listen(port, editor.LOCAL_HOST, () => {
    console.log(`Gospel Labs content editor: http://${editor.LOCAL_HOST}:${port}`);
    console.log(`Preview links open ${appUrl} (start it with npm run dev). Live content is checked against ${liveUrl}. Ctrl+C to stop.`);
  });
} else {
  const options = {
    mode: "hosted",
    root,
    host: String(arg("host", env.EDITOR_HOST ?? "")).trim(),
    users: String(env.EDITOR_USERS ?? "").split(",").map((user) => user.trim()).filter(Boolean),
    appUrl: String(arg("app", env.EDITOR_APP_URL ?? editor.DEFAULT_HOSTED_APP_URL)).replace(/\/$/, ""),
    author: { name: env.EDITOR_GIT_NAME || editor.DEFAULT_AUTHOR.name, email: env.EDITOR_GIT_EMAIL || editor.DEFAULT_AUTHOR.email },
    branch: String(arg("branch", env.EDITOR_BRANCH || editor.DEFAULT_BRANCH)),
    liveUrl,
  };
  let listen;
  try {
    listen = editor.parseListen(String(arg("listen", env.EDITOR_LISTEN ?? `${editor.LOCAL_HOST}:4100`)));
  } catch (error) {
    fail(error.message);
  }
  const problems = await editor.hostedStartupProblems(options);
  if (problems.length) fail(`not starting hosted mode:\n  - ${problems.join("\n  - ")}`);

  const server = createServer(editor.createEditorHandler(options));
  try {
    await editor.startListening(server, listen, env.EDITOR_SOCKET_GROUP || undefined);
  } catch (error) {
    fail(error.message);
  }
  const where = listen.kind === "unix" ? `unix:${listen.path}` : `${listen.host}:${listen.port}`;
  console.log(`Gospel Labs content editor (hosted) for https://${options.host}, listening on ${where}`);
  console.log(`Signed-in users allowed: ${options.users.join(", ")}. Saves commit to "${options.branch}" as ${options.author.name} <${options.author.email}>; never pushes.`);
  console.log(`Preview links open ${options.appUrl}. Live content is checked against ${liveUrl}. Only Caddy may reach ${where}.`);

  // Clean exit: stop accepting, drop open connections, remove the socket file.
  const stop = () => {
    server.close();
    server.closeAllConnections();
    if (listen.kind === "unix") rmSync(listen.path, { force: true });
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
