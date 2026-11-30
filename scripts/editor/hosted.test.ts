import { execFile, execFileSync } from "node:child_process";
import { cp, lstat, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createServer, request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { commitMessage, createEditorHandler, DEFAULT_AUTHOR, hostedStartupProblems, parseListen, startListening, type EditorOptions, type HostedOptions } from "./app";
import { getItem, listItems, type Verifier } from "./store";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const HOST = "editor.example.test";
const ORIGIN = `https://${HOST}`;
let root: string;
let server: Server | undefined;

/** Runs git in the temporary repository (never the real one). */
const git = (...args: string[]) => execFileSync("git", ["-C", root, "-c", "user.name=Test", "-c", "user.email=test@example.test", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });

beforeEach(async () => {
  // A temporary git repository holding a copy of the real content, on the "content" branch, committed.
  root = await mkdtemp(path.join(tmpdir(), "gl-editor-hosted-"));
  await cp(path.join(repo, "src/content"), path.join(root, "src/content"), { recursive: true });
  await mkdir(path.join(root, "src/data"), { recursive: true });
  await cp(path.join(repo, "src/data/question-bank.json"), path.join(root, "src/data/question-bank.json"));
  git("init", "--quiet", "--initial-branch=content");
  git("add", "-A");
  git("commit", "--quiet", "-m", "Initial content");
});
afterEach(async () => {
  if (server?.listening) await new Promise((resolve) => server!.close(resolve));
  server = undefined;
  await rm(root, { recursive: true, force: true });
});

/** Never touches the network. `online: "fail"` stands in for the Church's site being unreachable. */
const verifier = (online: "fail" | "empty" = "empty"): Verifier => ({
  verifySource: async () => null,
  sourceText: async (source, { offline }) => {
    if (!offline && online === "fail") throw new Error("getaddrinfo ENOTFOUND www.churchofjesuschrist.org");
    const { verses = [], excerpt } = source as { verses?: { text: string }[]; excerpt?: string };
    return [...verses.map((verse) => verse.text), excerpt ?? ""].join("\n");
  },
});

const hostedOptions = (overrides: Partial<HostedOptions> = {}): HostedOptions => ({
  mode: "hosted",
  root,
  host: HOST,
  users: ["softlocked"],
  appUrl: "https://gospellabs-test.example.test",
  author: DEFAULT_AUTHOR,
  branch: "content",
  page: async () => "<!doctype html><title>editor</title>",
  verifier: verifier(),
  log: () => {},
  ...overrides,
});

async function serve(options: EditorOptions): Promise<number> {
  server = createServer(createEditorHandler(options));
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
  json: () => Record<string, unknown>;
}

/** A raw HTTP request, so the test controls Host, Origin, and Remote-User exactly. */
function call(target: { port: number } | { socketPath: string }, method: string, url: string, headers: Record<string, string>, body?: unknown): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : JSON.stringify(body);
    const req = httpRequest({ ...("port" in target ? { host: "127.0.0.1", port: target.port } : { socketPath: target.socketPath }), method, path: url, headers: { ...headers, ...(data ? { "Content-Type": "application/json" } : {}) } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: text, json: () => JSON.parse(text) });
      });
    });
    req.on("error", reject);
    req.end(data);
  });
}

const signedIn = { Host: HOST, "Remote-User": "softlocked" };
const writeHeaders = { ...signedIn, Origin: ORIGIN };

async function firstDraft() {
  const draft = (await listItems(root)).find((item) => item.reviewStatus === "ai-draft");
  if (!draft) throw new Error("expected at least one ai-draft item in the content");
  return draft;
}
const commitCount = () => Number(git("rev-list", "--count", "HEAD").trim());
const status = () => git("status", "--porcelain");

describe("hosted mode: who may in", () => {
  it("needs a Remote-User on every request, from the allow-list", async () => {
    const port = await serve(hostedOptions());
    for (const url of ["/", "/api/config", "/api/items", "/api/item?type=investigations&id=one-by-one"]) {
      expect((await call({ port }, "GET", url, { Host: HOST })).status).toBe(403);
      expect((await call({ port }, "GET", url, { Host: HOST, "Remote-User": "" })).status).toBe(403);
      expect((await call({ port }, "GET", url, { Host: HOST, "Remote-User": "someone-else" })).status).toBe(403);
      expect((await call({ port }, "GET", url, { Host: HOST, "Remote-User": "SoftLocked" })).status).toBe(403);
      expect((await call({ port }, "GET", url, signedIn)).status).toBe(200);
    }
    const draft = await firstDraft();
    const save = { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] };
    expect((await call({ port }, "POST", "/api/save", { Host: HOST, Origin: ORIGIN }, save)).status).toBe(403);
    expect((await call({ port }, "POST", "/api/save", { Host: HOST, Origin: ORIGIN, "Remote-User": "mallory" }, save)).status).toBe(403);
    expect(commitCount()).toBe(1);
    expect(status()).toBe("");
  });

  it("answers only its own Host, and writes only from Origin https://<host>", async () => {
    const port = await serve(hostedOptions());
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, "evil.example.test", `${HOST}.evil.test`]) {
      expect((await call({ port }, "GET", "/api/items", { ...signedIn, Host: host })).status).toBe(403);
    }
    const draft = await firstDraft();
    const save = { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] };
    for (const origin of [undefined, `http://${HOST}`, "https://evil.example.test", `http://127.0.0.1:${port}`]) {
      const headers: Record<string, string> = { ...signedIn };
      if (origin) headers.Origin = origin;
      expect((await call({ port }, "POST", "/api/save", headers, save)).status).toBe(403);
    }
    expect(status()).toBe("");
    expect((await call({ port }, "POST", "/api/save", writeHeaders, save)).status).toBe(200);
  });

  it("has a /healthz with no sign-in and no data, for the container healthcheck", async () => {
    const port = await serve(hostedOptions());
    const reply = await call({ port }, "GET", "/healthz", { Host: `127.0.0.1:${port}` });
    expect(reply.status).toBe(200);
    expect(reply.json()).toEqual({ ok: true });
  });

  it("shows who is signed in, the branch, and the last commit", async () => {
    const port = await serve(hostedOptions());
    const config = (await call({ port }, "GET", "/api/config", signedIn)).json();
    expect(config).toMatchObject({ hosted: true, user: "softlocked", branch: "content", appUrl: "https://gospellabs-test.example.test", lastCommit: { subject: "Initial content" } });
    const page = await call({ port }, "GET", "/", signedIn);
    expect(page.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  });
});

describe("hosted mode: every save is a commit", () => {
  it("commits Mark reviewed as the editor's author, only the changed file", async () => {
    const port = await serve(hostedOptions());
    const draft = await firstDraft();
    const reply = await call({ port }, "POST", "/api/save", writeHeaders, { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] });
    expect(reply.status).toBe(200);
    const result = reply.json() as { ok: boolean; commit: { hash: string; subject: string } };
    expect(result).toMatchObject({ ok: true, written: true, commit: { subject: `Mark reviewed ${draft.type} ${draft.id}` } });
    expect(commitCount()).toBe(2);
    expect(status()).toBe("");
    expect(git("log", "-1", "--format=%an <%ae>%n%cn <%ce>%n%B").trim()).toBe(
      `SoftLocked Live Editor <editor@softlockedlive.com>\nSoftLocked Live Editor <editor@softlockedlive.com>\nMark reviewed ${draft.type} ${draft.id}\n\nSaved by softlocked in the content editor.`,
    );
    expect(git("show", "--name-only", "--format=", "HEAD").trim()).toBe(draft.file);
    expect(git("rev-parse", "--short", "HEAD").trim()).toBe(result.commit.hash);
    expect(git("branch", "--show-current").trim()).toBe("content");
  });

  it("names the edited field, and uses the configured author", async () => {
    const port = await serve(hostedOptions({ author: { name: "Owner Phone", email: "owner@example.test" } }));
    const item = (await getItem(root, "investigations", "one-by-one"))!;
    const reply = await call({ port }, "POST", "/api/save", writeHeaders, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: ["hook"], value: "A new hook in the owner's own words." }] });
    expect(reply.json()).toMatchObject({ ok: true, commit: { subject: "Edit investigations one-by-one: hook" } });
    expect(git("log", "-1", "--format=%an <%ae>").trim()).toBe("Owner Phone <owner@example.test>");
    expect(JSON.parse(await readFile(path.join(root, item.file), "utf8")).hook).toBe("A new hook in the owner's own words.");
    expect(status()).toBe("");
  });

  it("makes no commit when nothing changed or the save is refused", async () => {
    const port = await serve(hostedOptions());
    const item = (await getItem(root, "investigations", "one-by-one"))!;
    const same = await call({ port }, "POST", "/api/save", writeHeaders, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: ["hook"], value: item.fields.find((f) => f.label === "hook")!.value }] });
    expect(same.json()).toMatchObject({ ok: true, written: false });
    const bad = await call({ port }, "POST", "/api/save", writeHeaders, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: ["id"], value: "renamed" }] });
    expect(bad.status).toBe(422);
    expect(commitCount()).toBe(1);
    expect(status()).toBe("");
  });

  it("writes nothing, with a clear error, when the original sources can't be reached for a quotation", async () => {
    const port = await serve(hostedOptions({ verifier: verifier("fail") }));
    const item = (await getItem(root, "investigations", "one-by-one"))!;
    const reply = await call({ port }, "POST", "/api/save", writeHeaders, { type: "investigations", id: "one-by-one", hash: item.hash, changes: [{ path: ["hook"], value: "A hook quoting “purple elephants on the mountain”." }] });
    expect(reply.status).toBe(422);
    expect(reply.json()).toMatchObject({ ok: false, errors: [expect.stringContaining("Couldn't reach the original sources")] });
    expect(commitCount()).toBe(1);
    expect(status()).toBe("");
  });

  it("refuses to save while the working tree has other uncommitted changes", async () => {
    const port = await serve(hostedOptions());
    const draft = await firstDraft();
    const save = { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] };
    const before = await readFile(path.join(root, draft.file), "utf8");

    await writeFile(path.join(root, "notes.txt"), "an unrelated file\n");
    const untracked = await call({ port }, "POST", "/api/save", writeHeaders, save);
    expect(untracked.status).toBe(409);
    expect(untracked.json()).toMatchObject({ ok: false, errors: [expect.stringContaining("notes.txt")] });
    await rm(path.join(root, "notes.txt"));

    await writeFile(path.join(root, "src/data/question-bank.json"), (await readFile(path.join(root, "src/data/question-bank.json"), "utf8")) + "\n");
    expect((await call({ port }, "POST", "/api/save", writeHeaders, save)).status).toBe(409);
    expect(await readFile(path.join(root, draft.file), "utf8")).toBe(before);
    expect(commitCount()).toBe(1);
  });

  it("refuses to save on a branch other than the configured one", async () => {
    const port = await serve(hostedOptions());
    git("switch", "--quiet", "-c", "main");
    const draft = await firstDraft();
    const reply = await call({ port }, "POST", "/api/save", writeHeaders, { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] });
    expect(reply.status).toBe(409);
    expect(status()).toBe("");
  });

  it("undoes the save when the commit fails", async () => {
    const port = await serve(hostedOptions());
    const draft = await firstDraft();
    const before = await readFile(path.join(root, draft.file), "utf8");
    // A repository git can't write objects to makes the commit fail (a full disk or a read-only mount does too).
    const lockObjects = (mode: string) => execFileSync("chmod", ["-R", mode, path.join(root, ".git/objects")]);
    lockObjects("a-w");
    let reply: Reply;
    try {
      reply = await call({ port }, "POST", "/api/save", writeHeaders, { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] });
    } finally {
      lockObjects("u+w");
    }
    expect(reply.status).toBe(500);
    expect(reply.json()).toMatchObject({ ok: false, errors: [expect.stringContaining("so it was undone and nothing was saved")] });
    expect(await readFile(path.join(root, draft.file), "utf8")).toBe(before);
    expect(status()).toBe("");
    expect(commitCount()).toBe(1);
  });
});

describe("hosted mode: start-up checks", () => {
  it("starts on a clean tree on the right branch with users", async () => {
    expect(await hostedStartupProblems(hostedOptions())).toEqual([]);
  });

  it("refuses a dirty tree, the wrong branch, no users, or a bad host", async () => {
    await writeFile(path.join(root, "src/content/stray.json"), "{}\n");
    git("switch", "--quiet", "-c", "main");
    const problems = await hostedStartupProblems(hostedOptions({ users: [], host: "https://editor.example.test" }));
    expect(problems).toEqual([
      expect.stringContaining("--host"),
      expect.stringContaining("EDITOR_USERS"),
      expect.stringContaining("src/content/stray.json"),
      expect.stringContaining('"main" is checked out'),
    ]);
  });

  it("refuses a folder that isn't a git repository", async () => {
    await rm(path.join(root, ".git"), { recursive: true });
    expect(await hostedStartupProblems(hostedOptions())).toEqual([expect.stringContaining("isn't a git repository")]);
  });
});

describe("hosted mode on a unix socket", () => {
  const shortTemp = () => mkdtemp(path.join(tmpdir(), "gl-sock-"));

  it("replaces a stale socket, is mode 0660, serves /healthz and the checked API, and is removed on close", async () => {
    const dir = await shortTemp();
    const socketPath = path.join(dir, "api.sock");
    try {
      // A socket left behind by a process that died without cleaning up.
      await new Promise<void>((resolve, reject) => {
        const child = execFile(process.execPath, ["-e", `require("net").createServer().listen(${JSON.stringify(socketPath)}, () => { console.log("up"); setInterval(() => {}, 1000); })`]);
        child.stdout!.once("data", () => {
          child.kill("SIGKILL");
          child.once("exit", () => resolve());
        });
        child.once("error", reject);
      });
      expect((await lstat(socketPath)).isSocket()).toBe(true);

      server = createServer(createEditorHandler(hostedOptions()));
      await startListening(server, parseListen(`unix:${socketPath}`), String(process.getgid!()));
      const info = await stat(socketPath);
      expect(info.mode & 0o777).toBe(0o660);
      expect(info.gid).toBe(process.getgid!());

      const health = await call({ socketPath }, "GET", "/healthz", {});
      expect(health.status).toBe(200);
      expect((await call({ socketPath }, "GET", "/api/items", { Host: HOST })).status).toBe(403);
      expect((await call({ socketPath }, "GET", "/api/items", { ...signedIn, Host: "localhost" })).status).toBe(403);
      expect((await call({ socketPath }, "GET", "/api/items", signedIn)).status).toBe(200);
      const draft = await firstDraft();
      const save = { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] };
      expect((await call({ socketPath }, "POST", "/api/save", signedIn, save)).status).toBe(403);
      expect((await call({ socketPath }, "POST", "/api/save", writeHeaders, save)).json()).toMatchObject({ ok: true, commit: { subject: expect.stringMatching(/^Mark reviewed/) } });

      await new Promise((resolve) => server!.close(resolve));
      await expect(lstat(socketPath)).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("won't replace a file that isn't a socket", async () => {
    const dir = await shortTemp();
    const socketPath = path.join(dir, "api.sock");
    try {
      await writeFile(socketPath, "not a socket");
      server = createServer(createEditorHandler(hostedOptions()));
      await expect(startListening(server, parseListen(`unix:${socketPath}`))).rejects.toThrow("isn't a socket");
      expect(await readFile(socketPath, "utf8")).toBe("not a socket");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("local mode is unchanged", () => {
  it("answers only 127.0.0.1:<port> and localhost:<port>, needs no Remote-User, and never commits", async () => {
    const options = { mode: "local" as const, root, port: 0, appUrl: "http://localhost:3000", page: async () => "page", verifier: verifier(), log: () => {} };
    // The allowed hosts depend on the port, so listen first, then rebuild the handler for that port.
    const port = await serve(options);
    server!.removeAllListeners("request");
    server!.on("request", createEditorHandler({ ...options, port }));

    expect((await call({ port }, "GET", "/api/items", { Host: HOST, "Remote-User": "softlocked" })).json()).toEqual({ error: "Local only" });
    expect((await call({ port }, "GET", "/api/items", { Host: `127.0.0.1:${port}` })).status).toBe(200);
    expect((await call({ port }, "GET", "/api/items", { Host: `localhost:${port}` })).status).toBe(200);
    expect((await call({ port }, "GET", "/healthz", { Host: `127.0.0.1:${port}` })).status).toBe(404);
    expect((await call({ port }, "GET", "/api/config", { Host: `127.0.0.1:${port}` })).json()).toEqual({
      appUrl: "http://localhost:3000",
      types: expect.any(Array),
      reviewStatuses: expect.any(Array),
    });

    const draft = await firstDraft();
    const save = { type: draft.type, id: draft.id, hash: draft.hash, changes: [{ path: ["reviewStatus"], value: "ceo-reviewed" }] };
    expect((await call({ port }, "POST", "/api/save", { Host: `127.0.0.1:${port}`, Origin: "https://evil.example.test" }, save)).json()).toEqual({ error: "Local only" });
    // No Origin (curl) or a local one is allowed, as before.
    const saved = await call({ port }, "POST", "/api/save", { Host: `127.0.0.1:${port}`, Origin: `http://localhost:${port}` }, save);
    expect(saved.json()).toMatchObject({ ok: true, written: true });
    expect(saved.json().commit).toBeUndefined();
    expect(commitCount()).toBe(1);
    expect(status().trim()).toBe(`M ${draft.file}`);
  });
});

describe("helpers", () => {
  it("parses --listen", () => {
    expect(parseListen("0.0.0.0:4100")).toEqual({ kind: "tcp", host: "0.0.0.0", port: 4100 });
    expect(parseListen("[::]:4100")).toEqual({ kind: "tcp", host: "::", port: 4100 });
    expect(parseListen("4100")).toEqual({ kind: "tcp", host: "127.0.0.1", port: 4100 });
    expect(parseListen("unix:/run/editor/api.sock")).toEqual({ kind: "unix", path: "/run/editor/api.sock" });
    expect(() => parseListen("unix:relative.sock")).toThrow();
    expect(() => parseListen("0.0.0.0:99999")).toThrow();
    expect(() => parseListen("editor")).toThrow();
  });

  it("writes commit messages", () => {
    const request = (value: string) => ({ type: "daily", id: "d1", hash: "", changes: [{ path: ["reviewStatus"], value }] });
    expect(commitMessage(request("ceo-reviewed"), ["reviewStatus"], "softlocked")).toBe("Mark reviewed daily d1\n\nSaved by softlocked in the content editor.");
    expect(commitMessage(request("ai-draft"), ["reviewStatus"], "softlocked").split("\n")[0]).toBe("Edit daily d1: reviewStatus");
    expect(commitMessage(request("x"), ["a", "b", "c", "d", "e"], "u").split("\n")[0]).toBe("Edit daily d1: a, b, c and 2 more");
  });
});
