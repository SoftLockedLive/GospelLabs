/**
 * The editor's HTTP handling, for both modes (server.mjs reads the flags and starts it):
 *
 * - local (`npm run editor`): 127.0.0.1 only, answers only requests addressed to 127.0.0.1:<port> or
 *   localhost:<port>, saves without committing. Unchanged from before hosted mode existed.
 * - hosted (`--hosted`, see HOSTING.md): behind Caddy forward_auth to Authelia. Answers only requests for the
 *   configured host, needs an allowed `Remote-User` on every request but /healthz, needs Origin
 *   https://<host> on writes, and commits each save to the current branch. The port (or socket) must only
 *   be reachable from Caddy: anyone who can reach it directly can claim any Remote-User.
 *
 * Marker for the build check: GL-CONTENT-EDITOR
 */
import { chmod, chown, lstat, readFile, unlink } from "node:fs/promises";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { REVIEW_STATUSES } from "../../src/domain/review-status";
import { commitFiles, currentBranch, lastCommit, restoreFiles, uncommittedFiles, type GitAuthor } from "./git";
import { ART_FILE, artCommitMessage, readArt, readArtImage, saveArtUse, type ArtUseRequest } from "./art";
import { DEFAULT_LIVE_URL, liveReport, type Fetcher } from "./deployed";
import { CONTENT_TYPES } from "./registry";
import { getItem, listItems, saveItem, type SaveRequest, type Verifier } from "./store";

interface CommonOptions {
  /** The repository root holding src/content and src/data. */
  root: string;
  /** Where Preview links open. */
  appUrl: string;
  /** The page's HTML; read from page.html when omitted. */
  page?: () => Promise<string>;
  /** Tests pass an offline verifier; the default checks the Church's and BYU's pages. */
  verifier?: Verifier;
  log?: (line: string) => void;
  /** The live app's /version.json, for "what's live" (deployed.ts). Defaults to the public site. */
  liveUrl?: string;
  /** Tests pass a stand-in; the default is the global fetch. */
  fetchLive?: Fetcher;
}

export interface LocalOptions extends CommonOptions {
  mode: "local";
  port: number;
}

export interface HostedOptions extends CommonOptions {
  mode: "hosted";
  /** The public host name, e.g. editor.softlockedlive.com. Requests for any other Host are refused. */
  host: string;
  /** Remote-User values allowed in. */
  users: readonly string[];
  /** Commits are made as this author. */
  author: GitAuthor;
  /** The branch saves are committed to; the editor refuses to save on any other. */
  branch: string;
}

export type EditorOptions = LocalOptions | HostedOptions;

export const LOCAL_HOST = "127.0.0.1";
export const DEFAULT_AUTHOR: GitAuthor = { name: "SoftLocked Live Editor", email: "editor@softlockedlive.com" };
export const DEFAULT_HOSTED_APP_URL = "https://gospellabs-test.softlockedlive.com";
export const DEFAULT_BRANCH = "content";
export { DEFAULT_LIVE_URL } from "./deployed";

const PAGE_URL = new URL("./page.html", import.meta.url);
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'";
/** /art/<slug>-600.webp or -1200.webp: the paintings, read-only (art.ts checks the name again). */
const ART_ROUTE = /^\/art\/([a-z0-9-]+-(?:600|1200)\.webp)$/;

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

function send(res: ServerResponse, status: number, body: unknown, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
  res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 5_000_000) throw new Error("Request too large");
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/** Problems that stop hosted mode from starting: config, the branch, and a working tree that isn't clean. */
export async function hostedStartupProblems(options: HostedOptions): Promise<string[]> {
  const problems: string[] = [];
  if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(options.host)) problems.push(`--host must be a host name such as editor.softlockedlive.com (got "${options.host}")`);
  if (!options.users.length) problems.push("EDITOR_USERS must list who may sign in (Authelia user names, comma-separated)");
  let branch: string | null;
  try {
    branch = await currentBranch(options.root);
    const dirty = await uncommittedFiles(options.root);
    if (dirty.length) problems.push(`the working tree has uncommitted changes; commit or discard them first:\n    ${dirty.join("\n    ")}`);
  } catch (error) {
    return [...problems, `${options.root} isn't a git repository the editor can use (${error instanceof Error ? error.message : String(error)})`];
  }
  if (branch !== options.branch) problems.push(`saves are committed to the "${options.branch}" branch, but ${branch ? `"${branch}"` : "a detached HEAD"} is checked out (git switch ${options.branch}, or pass --branch)`);
  return problems;
}

/** A commit message for a save: "Mark reviewed <type> <id>" or "Edit <type> <id>: <fields>". */
export function commitMessage(request: SaveRequest, labels: string[], user: string): string {
  const onlyReview = labels.length === 1 && labels[0] === "reviewStatus" && request.changes.some((c) => c.path.length === 1 && c.path[0] === "reviewStatus" && c.value === "ceo-reviewed");
  const shown = labels.length > 3 ? `${labels.slice(0, 3).join(", ")} and ${labels.length - 3} more` : labels.join(", ");
  const subject = onlyReview ? `Mark reviewed ${request.type} ${request.id}` : `Edit ${request.type} ${request.id}: ${shown || "text"}`;
  return `${subject}\n\nSaved by ${user} in the content editor.`;
}

export function createEditorHandler(options: EditorOptions): Handler {
  const log = options.log ?? ((line: string) => console.log(line));
  const page = options.page ?? (() => readFile(PAGE_URL, "utf8"));
  const hosted = options.mode === "hosted" ? options : null;
  const localHosts = options.mode === "local" ? new Set([`${LOCAL_HOST}:${options.port}`, `localhost:${options.port}`]) : new Set<string>();
  const users = new Set(hosted?.users ?? []);
  const hostedOrigin = hosted && `https://${hosted.host.toLowerCase()}`;

  /** Hosted saves run one at a time, from the clean-tree check to the commit. */
  let queue: Promise<unknown> = Promise.resolve();
  const serialized = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  };

  /** Hosted: the branch must be the configured one and the working tree clean before anything is written. */
  async function hostedTreeProblem(opts: HostedOptions): Promise<{ status: number; body: unknown } | null> {
    const branch = await currentBranch(opts.root);
    if (branch !== opts.branch) {
      return { status: 409, body: { ok: false, errors: [`The server has ${branch ? `"${branch}"` : "a detached HEAD"} checked out, not "${opts.branch}". Nothing was written.`] } };
    }
    const dirty = await uncommittedFiles(opts.root);
    if (dirty.length) {
      return { status: 409, body: { ok: false, errors: [`The server's working tree has uncommitted changes (${dirty.join(", ")}). Nothing was written; commit or discard them on the server first.`] } };
    }
    return null;
  }

  /** Hosted: commits the one file a save wrote; if that fails, puts the file back and reports nothing saved. */
  async function commitOrUndo(opts: HostedOptions, file: string, message: string, done: (hash: string) => void, body: object): Promise<{ status: number; body: unknown }> {
    try {
      const commit = await commitFiles(opts.root, [file], message, opts.author);
      done(commit.hash);
      return { status: 200, body: { ...body, commit } };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      try {
        await restoreFiles(opts.root, [file]);
      } catch (restoreError) {
        console.error(restoreError);
        return { status: 500, body: { ok: false, errors: [`Saved ${file} but couldn't commit it (${reason}), and couldn't undo the save either. Fix it on the server.`] } };
      }
      return { status: 500, body: { ok: false, errors: [`Couldn't commit the change, so it was undone and nothing was saved (${reason}).`] } };
    }
  }

  async function hostedSave(opts: HostedOptions, request: SaveRequest, user: string): Promise<{ status: number; body: unknown }> {
    const problem = await hostedTreeProblem(opts);
    if (problem) return problem;
    const before = await getItem(opts.root, request.type, request.id);
    const result = await saveItem(opts.root, request, opts.verifier);
    if (!result.ok || !result.written) return { status: result.ok ? 200 : 422, body: result };
    const fields = new Map((before?.fields ?? []).map((field) => [JSON.stringify(field.path), field]));
    const labels = [
      ...new Set(
        (request.changes ?? []).flatMap((change) => {
          const field = fields.get(JSON.stringify(change.path));
          return field && field.value !== change.value ? [field.label] : [];
        }),
      ),
    ];
    return commitOrUndo(opts, result.item.file, commitMessage(request, labels, user), (hash) => log(`saved  ${result.item.file}  (${result.item.type}/${result.item.id})  commit ${hash}  by ${user}`), result);
  }

  async function hostedArtSave(opts: HostedOptions, request: ArtUseRequest, user: string): Promise<{ status: number; body: unknown }> {
    const problem = await hostedTreeProblem(opts);
    if (problem) return problem;
    const result = await saveArtUse(opts.root, request);
    if (!result.ok || !result.written) return { status: result.ok ? 200 : 422, body: result };
    const what = `${result.target.type}/${result.target.id} → ${result.slug ?? "default"}`;
    return commitOrUndo(opts, ART_FILE, artCommitMessage(result, user), (hash) => log(`saved  ${ART_FILE}  (${what})  commit ${hash}  by ${user}`), result);
  }

  return async (req, res) => {
    try {
      const pathname = (req.url ?? "/").split("?")[0];
      if (hosted && req.method === "GET" && pathname === "/healthz") {
        // For the container healthcheck: any Host, no sign-in, and nothing about the content.
        return send(res, 200, { ok: true });
      }

      let user = "";
      if (hosted) {
        if ((req.headers.host ?? "").toLowerCase() !== hosted.host.toLowerCase()) return send(res, 403, { error: "Wrong host" });
        const remoteUser = req.headers["remote-user"];
        user = typeof remoteUser === "string" ? remoteUser.trim() : "";
        if (!user) return send(res, 403, { error: "Not signed in" });
        if (!users.has(user)) return send(res, 403, { error: "Not allowed" });
      } else if (!localHosts.has(req.headers.host ?? "")) {
        // Only this machine, by name: refuses requests a web page might make through DNS rebinding.
        return send(res, 403, { error: "Local only" });
      }
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

      if (req.method === "GET" && url.pathname === "/") {
        res.setHeader("Content-Security-Policy", hosted ? `${CSP}; frame-ancestors 'none'` : CSP);
        if (hosted) res.setHeader("X-Frame-Options", "DENY");
        return send(res, 200, await page(), "text/html; charset=utf-8");
      }
      if (req.method === "GET" && url.pathname === "/api/config") {
        const config = { appUrl: options.appUrl, types: CONTENT_TYPES.map(({ id, label }) => ({ id, label })), reviewStatuses: REVIEW_STATUSES };
        if (!hosted) return send(res, 200, config);
        return send(res, 200, { ...config, hosted: true, user, branch: await currentBranch(hosted.root), lastCommit: await lastCommit(hosted.root) });
      }
      if (req.method === "GET" && url.pathname === "/api/live") {
        return send(res, 200, await liveReport(options.root, options.liveUrl ?? DEFAULT_LIVE_URL, options.fetchLive ?? (fetch as Fetcher)));
      }
      if (req.method === "GET" && url.pathname === "/api/items") return send(res, 200, await listItems(options.root));
      if (req.method === "GET" && url.pathname === "/api/item") {
        const item = await getItem(options.root, url.searchParams.get("type") ?? "", url.searchParams.get("id") ?? "");
        return item ? send(res, 200, item) : send(res, 404, { error: "Not found" });
      }
      if (req.method === "GET" && url.pathname === "/api/art") return send(res, 200, await readArt(options.root));
      const image = req.method === "GET" ? ART_ROUTE.exec(url.pathname) : null;
      if (image) {
        const bytes = await readArtImage(options.root, image[1]);
        if (!bytes) return send(res, 404, { error: "Not found" });
        res.writeHead(200, { "Content-Type": "image/webp", "Content-Length": bytes.length, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
        res.end(bytes);
        return;
      }
      if (req.method === "POST" && (url.pathname === "/api/save" || url.pathname === "/api/art-use")) {
        // Same-origin JSON only: another site can't post here without a preflight this server never answers.
        const origin = req.headers.origin;
        if (hosted) {
          if (origin?.toLowerCase() !== hostedOrigin) return send(res, 403, { error: "Wrong origin" });
        } else if (origin && !localHosts.has(origin.replace(/^http:\/\//, ""))) return send(res, 403, { error: "Local only" });
        if (!String(req.headers["content-type"]).startsWith("application/json")) return send(res, 415, { error: "JSON only" });
        if (url.pathname === "/api/art-use") {
          const request = (await readBody(req)) as ArtUseRequest;
          if (hosted) {
            const { status, body } = await serialized(() => hostedArtSave(hosted, request, user));
            return send(res, status, body);
          }
          const result = await saveArtUse(options.root, request);
          if (result.ok && result.written) log(`saved  ${ART_FILE}  (${result.target.type}/${result.target.id} → ${result.slug ?? "default"})`);
          return send(res, result.ok ? 200 : 422, result);
        }
        const request = (await readBody(req)) as SaveRequest;
        if (hosted) {
          const { status, body } = await serialized(() => hostedSave(hosted, request, user));
          return send(res, status, body);
        }
        const result = await saveItem(options.root, request, options.verifier);
        if (result.ok && result.written) log(`saved  ${result.item.file}  (${result.item.type}/${result.item.id})`);
        return send(res, result.ok ? 200 : 422, result);
      }
      send(res, 404, { error: "Not found" });
    } catch (error) {
      console.error(error);
      send(res, 500, { ok: false, errors: [error instanceof Error ? error.message : String(error)] });
    }
  };
}

// --- Listening ----------------------------------------------------------------------

export type Listen = { kind: "tcp"; host: string; port: number } | { kind: "unix"; path: string };

/** "unix:/run/editor/api.sock", "0.0.0.0:4100", "[::]:4100", or a bare port (127.0.0.1). */
export function parseListen(value: string): Listen {
  if (value.startsWith("unix:")) {
    const socketPath = value.slice("unix:".length);
    if (!socketPath.startsWith("/")) throw new Error(`--listen unix: needs an absolute path (got "${value}")`);
    return { kind: "unix", path: socketPath };
  }
  const match = /^(?:\[([^\]]+)\]|([^:]+)):(\d+)$/.exec(value) ?? (/^\d+$/.test(value) ? [value, undefined, LOCAL_HOST, value] : null);
  const port = match ? Number(match[3]) : NaN;
  if (!match || !(port > 0 && port < 65536)) throw new Error(`--listen must be host:port or unix:/path (got "${value}")`);
  return { kind: "tcp", host: match[1] ?? match[2]!, port };
}

/** A group id from a number or a name in /etc/group. */
export async function resolveGroup(group: string): Promise<number> {
  if (/^\d+$/.test(group)) return Number(group);
  const line = (await readFile("/etc/group", "utf8").catch(() => "")).split("\n").find((entry) => entry.split(":")[0] === group);
  const gid = line ? Number(line.split(":")[2]) : NaN;
  if (!Number.isInteger(gid)) throw new Error(`EDITOR_SOCKET_GROUP: no group "${group}" (use a numeric gid)`);
  return gid;
}

/**
 * Starts `server` listening. A unix socket replaces a stale socket file left by a crash (never any other
 * kind of file), is made mode 0660, and is given `socketGroup` when set; closing the server removes it.
 */
export async function startListening(server: Server, listen: Listen, socketGroup?: string): Promise<void> {
  if (listen.kind === "unix") {
    const existing = await lstat(listen.path).catch(() => null);
    if (existing && !existing.isSocket()) throw new Error(`${listen.path} exists and isn't a socket; not replacing it`);
    if (existing) await unlink(listen.path);
  }
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    const done = () => {
      server.off("error", reject);
      resolve();
    };
    if (listen.kind === "unix") server.listen(listen.path, done);
    else server.listen(listen.port, listen.host, done);
  });
  if (listen.kind === "unix") {
    try {
      if (socketGroup) await chown(listen.path, process.getuid?.() ?? -1, await resolveGroup(socketGroup));
      await chmod(listen.path, 0o660);
    } catch (error) {
      server.close();
      throw error;
    }
  }
}
