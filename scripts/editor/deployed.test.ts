import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createEditorHandler, DEFAULT_AUTHOR } from "./app";
import { DEFAULT_LIVE_URL, fetchLiveBuild, liveReport, type Fetcher } from "./deployed";
import { commitInHistory } from "./git";
import { listItems, type ItemSummary } from "./store";

const repo = fileURLToPath(new URL("../../", import.meta.url));
let root: string;
let server: Server | undefined;

/** Runs git in the temporary repository (never the real one). */
const git = (...args: string[]) => execFileSync("git", ["-C", root, "-c", "user.name=Test", "-c", "user.email=test@example.test", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { encoding: "utf8" });
const head = () => git("rev-parse", "--short", "HEAD").trim();

beforeEach(async () => {
  // A temporary git repository holding a copy of the real content, committed: that commit is "live".
  root = await mkdtemp(path.join(tmpdir(), "gl-editor-live-"));
  await cp(path.join(repo, "src/content"), path.join(root, "src/content"), { recursive: true });
  await mkdir(path.join(root, "src/data"), { recursive: true });
  await cp(path.join(repo, "src/data/question-bank.json"), path.join(root, "src/data/question-bank.json"));
  git("init", "--quiet", "--initial-branch=content");
  git("add", "-A");
  git("commit", "--quiet", "-m", "Live content");
});
afterEach(async () => {
  if (server?.listening) await new Promise((resolve) => server!.close(resolve));
  server = undefined;
  await rm(root, { recursive: true, force: true });
});

/** A stand-in for the live site: answers with `body` (or fails), and records what was asked for. Never the network. */
function fakeLive(body: unknown, options: { status?: number; fail?: string } = {}) {
  const asked: string[] = [];
  const fetcher: Fetcher = async (url) => {
    asked.push(url);
    if (options.fail) throw new Error(options.fail);
    return { ok: (options.status ?? 200) < 400, status: options.status ?? 200, json: async () => body };
  };
  return { fetcher, asked };
}
const liveAt = (commit: string | undefined) => fakeLive({ version: "20261128000000", release: "4.5.0.0", title: "Christmas update", highlights: [], ...(commit === undefined ? {} : { commit }) }).fetcher;

const URL_ = "https://live.example.test/version.json";
const key = (item: ItemSummary) => `${item.type}/${item.id}`;

/** Changes one item's title in its file (whole-file rewrite: only that item's JSON differs). */
async function retitle(item: ItemSummary, title: string) {
  const file = path.join(root, item.file);
  const data = JSON.parse(await readFile(file, "utf8"));
  const target = item.file.endsWith(`/${item.id}.json`) ? data : Object.values(data).find(Array.isArray)!.find((entry: { id: string }) => entry.id === item.id);
  for (const field of ["title", "name", "question"]) if (typeof target[field] === "string") target[field] = title;
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
}

async function pick() {
  const items = await listItems(root);
  const inSharedFile = items.find((item) => item.type === "connect");
  const ownFile = items.find((item) => item.type === "investigations");
  if (!inSharedFile || !ownFile) throw new Error("expected connect sessions and investigations in the content");
  const neighbour = items.find((item) => item.file === inSharedFile.file && item.id !== inSharedFile.id);
  if (!neighbour) throw new Error("expected sessions.json to hold more than one session");
  return { items, inSharedFile, ownFile, neighbour };
}

describe("reading the live build", () => {
  it("takes the release and a hex commit from /version.json, asking past any cache", async () => {
    const { fetcher, asked } = fakeLive({ version: "b", release: "4.5.0.0", commit: "ABC1234" });
    expect(await fetchLiveBuild(URL_, fetcher)).toEqual({ live: { release: "4.5.0.0", commit: "abc1234" }, problem: null });
    expect(asked[0]).toMatch(/^https:\/\/live\.example\.test\/version\.json\?t=\d+$/);
  });

  it("drops anything that isn't a plain hash, so nothing from the site reaches git as an option or revision", async () => {
    for (const commit of ["--output=/tmp/x", "HEAD", "abc1234^", "main", "abc 123", 1234567]) {
      expect((await fetchLiveBuild(URL_, fakeLive({ version: "b", release: "4.5.0.0", commit }).fetcher)).live?.commit).toBeNull();
    }
    expect(await commitInHistory(root, "HEAD")).toBeNull();
    expect(await commitInHistory(root, "--all")).toBeNull();
  });

  it("reports an unreachable site, an error status, and a reply without a version as problems", async () => {
    expect((await fetchLiveBuild(URL_, fakeLive(null, { fail: "getaddrinfo ENOTFOUND" }).fetcher)).problem).toMatch(/couldn't reach the live site .*ENOTFOUND/);
    expect((await fetchLiveBuild(URL_, fakeLive({}, { status: 502 }).fetcher)).problem).toBe("the live site answered 502");
    expect((await fetchLiveBuild(URL_, fakeLive({ release: "4.5.0.0" }).fetcher)).problem).toMatch(/no version/);
  });
});

describe("what's live", () => {
  it("is everything, right after the live commit", async () => {
    const report = await liveReport(root, URL_, liveAt(head()));
    expect(report).toMatchObject({ known: true, problem: null, notLive: [], live: { release: "4.5.0.0", commit: head() } });
  });

  it("marks exactly the edited items not live, in a shared file and in their own file, committed or not", async () => {
    const live = head();
    const { inSharedFile, ownFile, neighbour } = await pick();
    await retitle(inSharedFile, "A new title");
    await retitle(ownFile, "Another new title");
    let report = await liveReport(root, URL_, liveAt(live));
    expect(report.notLive.sort()).toEqual([key(inSharedFile), key(ownFile)].sort());
    expect(report.notLive).not.toContain(key(neighbour)); // same file, unchanged item: still live

    // Committing doesn't make it live: only deploying does.
    git("commit", "--quiet", "-am", "Edits");
    report = await liveReport(root, URL_, liveAt(live));
    expect(report.notLive.sort()).toEqual([key(inSharedFile), key(ownFile)].sort());

    // Deploying that commit does.
    report = await liveReport(root, URL_, liveAt(head()));
    expect(report.notLive).toEqual([]);
  });

  it("counts a new item, which the live build never had, as not live", async () => {
    const live = head();
    const { ownFile } = await pick();
    const copy = JSON.parse(await readFile(path.join(root, ownFile.file), "utf8"));
    copy.id = "brand-new-investigation";
    await writeFile(path.join(root, "src/content/investigations/brand-new-investigation.json"), JSON.stringify(copy, null, 2));
    const report = await liveReport(root, URL_, liveAt(live));
    expect(report.notLive).toContain("investigations/brand-new-investigation");
  });

  it("is live again when an edit is put back, even though the file was rewritten", async () => {
    const live = head();
    const { inSharedFile } = await pick();
    await retitle(inSharedFile, "Temporary");
    await retitle(inSharedFile, inSharedFile.title);
    const file = path.join(root, inSharedFile.file);
    await writeFile(file, JSON.stringify(JSON.parse(await readFile(file, "utf8")))); // same JSON, different text
    expect(git("status", "--porcelain")).not.toBe("");
    expect((await liveReport(root, URL_, liveAt(live))).notLive).toEqual([]);
  });

  it("is unknown here when the live commit isn't in this history, or the build doesn't name one", async () => {
    const other = await liveReport(root, URL_, liveAt("0123456789abcdef0123456789abcdef01234567"));
    expect(other).toMatchObject({ known: false, notLive: [] });
    expect(other.problem).toMatch(/isn't in this repository's history/);

    // A commit that exists but isn't in HEAD's history (another branch) is unknown too.
    git("switch", "--quiet", "-c", "elsewhere");
    git("commit", "--quiet", "--allow-empty", "-m", "Elsewhere");
    const elsewhere = head();
    git("switch", "--quiet", "content");
    expect((await liveReport(root, URL_, liveAt(elsewhere))).known).toBe(false);

    const old = await liveReport(root, URL_, liveAt(undefined));
    expect(old).toMatchObject({ known: false, live: { release: "4.5.0.0", commit: null } });
    expect(old.problem).toMatch(/before 4\.5/);

    const down = await liveReport(root, URL_, fakeLive(null, { fail: "timeout" }).fetcher);
    expect(down).toMatchObject({ known: false, live: null });
  });

  it("is unknown outside a git repository (local mode on an exported copy)", async () => {
    await rm(path.join(root, ".git"), { recursive: true, force: true });
    const report = await liveReport(root, URL_, liveAt("abc1234"));
    expect(report).toMatchObject({ known: false, notLive: [] });
  });
});

describe("GET /api/live", () => {
  function get(port: number, url: string, headers: Record<string, string>): Promise<{ status: number; json: () => Record<string, unknown> }> {
    return new Promise((resolve, reject) => {
      const req = httpRequest({ host: "127.0.0.1", port, method: "GET", path: url, headers }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, json: () => JSON.parse(Buffer.concat(chunks).toString("utf8")) }));
      });
      req.on("error", reject);
      req.end();
    });
  }
  /** Listens on a free port; the handler is made once the port is known (local mode answers only its own port). */
  async function serve(handler: (port: number) => ReturnType<typeof createEditorHandler>) {
    const slot: { handle?: ReturnType<typeof createEditorHandler> } = {};
    server = createServer((req, res) => slot.handle!(req, res));
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    slot.handle = handler(port);
    return port;
  }

  it("answers in local mode, from the configured URL", async () => {
    const live = head();
    const { inSharedFile } = await pick();
    await retitle(inSharedFile, "Changed locally");
    const { fetcher, asked } = fakeLive({ version: "b", release: "4.5.0.0", commit: live });
    const port = await serve((port) => createEditorHandler({ mode: "local", root, port, appUrl: "http://localhost:3000", liveUrl: URL_, fetchLive: fetcher, log: () => {} }));
    const reply = await get(port, "/api/live", { Host: `127.0.0.1:${port}` });
    expect(reply.status).toBe(200);
    expect(reply.json()).toMatchObject({ known: true, notLive: [key(inSharedFile)], live: { release: "4.5.0.0", commit: live }, url: URL_ });
    expect(asked[0].startsWith(`${URL_}?t=`)).toBe(true);
  });

  it("needs a sign-in in hosted mode, and defaults to the public site", async () => {
    const { fetcher, asked } = fakeLive({ version: "b", release: "4.5.0.0", commit: head() });
    const port = await serve(() =>
      createEditorHandler({ mode: "hosted", root, host: "editor.example.test", users: ["softlocked"], appUrl: "https://x.example.test", author: DEFAULT_AUTHOR, branch: "content", fetchLive: fetcher, log: () => {} }),
    );
    expect((await get(port, "/api/live", { Host: "editor.example.test" })).status).toBe(403);
    expect(asked).toEqual([]);
    const reply = await get(port, "/api/live", { Host: "editor.example.test", "Remote-User": "softlocked" });
    expect(reply.json()).toMatchObject({ known: true, notLive: [] });
    expect(asked[0].startsWith(`${DEFAULT_LIVE_URL}?t=`)).toBe(true);
  });
});
