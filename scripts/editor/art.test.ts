import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createServer, request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createEditorHandler, DEFAULT_AUTHOR, type EditorOptions, type HostedOptions } from "./app";
import { ART_FILE, readArt, readArtImage, saveArtUse } from "./art";
import { removeObjectKey, setObjectString } from "./json-text";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const HOST = "editor.example.test";
let root: string;
let server: Server | undefined;

const git = (...args: string[]) => execFileSync("git", ["-C", root, "-c", "user.name=Test", "-c", "user.email=test@example.test", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });

/** Stand-in WebP bytes: the route serves files as they are, it never decodes them. */
const FAKE_WEBP = Buffer.from("RIFF\0\0\0\0WEBPVP8 fake");
let slugs: string[];

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "gl-editor-art-"));
  await cp(path.join(repo, "src/content"), path.join(root, "src/content"), { recursive: true });
  await mkdir(path.join(root, "src/data"), { recursive: true });
  await cp(path.join(repo, "src/data/question-bank.json"), path.join(root, "src/data/question-bank.json"));
  slugs = (JSON.parse(await readFile(path.join(root, ART_FILE), "utf8")) as { artworks: { slug: string }[] }).artworks.map((artwork) => artwork.slug);
  await mkdir(path.join(root, "public/art"), { recursive: true });
  for (const slug of slugs.slice(0, 2)) for (const width of [600, 1200]) await writeFile(path.join(root, "public/art", `${slug}-${width}.webp`), FAKE_WEBP);
  await writeFile(path.join(root, "package.json"), '{"secret":true}');
});
afterEach(async () => {
  if (server?.listening) await new Promise((resolve) => server!.close(resolve));
  server = undefined;
  await rm(root, { recursive: true, force: true });
});

const readArtText = () => readFile(path.join(root, ART_FILE), "utf8");
const uses = async () => (JSON.parse(await readArtText()) as { uses: Record<string, string> }).uses;

/** Lines of `after` that aren't in `before`, and the other way round. */
function lineDiff(before: string, after: string) {
  const a = before.split("\n");
  const b = after.split("\n");
  return { added: b.filter((line) => !a.includes(line)), removed: a.filter((line) => !b.includes(line)) };
}

describe("json-text: object members", () => {
  const text = '{\n  "uses": {\n    "a": "x",\n    "b": "y",\n    "c": "z"\n  },\n  "other": [1, 2]\n}\n';
  it("adds a key after the last, on its own line with the same indentation", () => {
    expect(setObjectString(text, ["uses"], "d", "w")).toBe('{\n  "uses": {\n    "a": "x",\n    "b": "y",\n    "c": "z",\n    "d": "w"\n  },\n  "other": [1, 2]\n}\n');
  });
  it("replaces an existing key's value in place", () => {
    expect(setObjectString(text, ["uses"], "b", "q")).toBe(text.replace('"b": "y"', '"b": "q"'));
  });
  it("removes the first, a middle, the last, and the only key cleanly", () => {
    expect(removeObjectKey(text, ["uses"], "a")).toBe(text.replace('    "a": "x",\n', ""));
    expect(removeObjectKey(text, ["uses"], "b")).toBe(text.replace('    "b": "y",\n', ""));
    expect(removeObjectKey(text, ["uses"], "c")).toBe(text.replace(',\n    "c": "z"', ""));
    expect(removeObjectKey('{ "uses": { "a": "x" } }', ["uses"], "a")).toBe('{ "uses": {} }');
    expect(removeObjectKey(text, ["uses"], "missing")).toBe(text);
  });
  it("adds to an empty object, and never treats inherited names as keys", () => {
    expect(JSON.parse(setObjectString('{\n  "uses": {}\n}\n', ["uses"], "a", "x"))).toEqual({ uses: { a: "x" } });
    expect(JSON.parse(setObjectString(text, ["uses"], "constructor", "x")).uses.constructor).toBe("x");
    expect(removeObjectKey(text, ["uses"], "toString")).toBe(text);
  });
});

describe("saving a painting", () => {
  it("lists every painting, the uses, and investigations, Connect moments, and sections as targets", async () => {
    const art = await readArt(root);
    expect(art.artworks.map((artwork) => artwork.slug)).toEqual(slugs);
    expect(art.targets.find((target) => target.type === "investigations" && target.id === "one-by-one")).toMatchObject({ use: "one-by-one", fallback: expect.any(String) });
    expect(art.targets.find((target) => target.type === "connect" && target.id === "it-is-written")).toMatchObject({ use: "connect:it-is-written" });
    expect(art.targets.filter((target) => target.type === "section").map((target) => target.id)).toEqual(["home", "connect", "character", "explorer", "journal"]);
    expect(art.targets.filter((target) => target.type === "advent").map((target) => target.use)).toEqual(Array.from({ length: 25 }, (_, index) => `advent:${index + 1}`));
    expect(art.targets.some((target) => target.type === "daily" || target.type === "questions")).toBe(false);
  });

  it("sets a painting for an item that had none, adding one line", async () => {
    const before = await readArtText();
    const art = await readArt(root);
    const result = await saveArtUse(root, { type: "connect", id: "it-is-written", slug: slugs[3], hash: art.hash });
    expect(result).toMatchObject({ ok: true, written: true, slug: slugs[3], target: { use: "connect:it-is-written" } });
    expect((await uses())["connect:it-is-written"]).toBe(slugs[3]);
    const diff = lineDiff(before, await readArtText());
    // The line before gains its comma; nothing else changes.
    expect(diff.removed).toHaveLength(1);
    expect(diff.added).toEqual([`${diff.removed[0]},`, `    "connect:it-is-written": "${slugs[3]}"`]);
    expect((await readArtText()).split("\n").length).toBe(before.split("\n").length + 1);
  });

  it("changes a painting, touching only that line", async () => {
    const before = await readArtText();
    const current = (await uses())["one-by-one"];
    const next = slugs.find((slug) => slug !== current)!;
    const result = await saveArtUse(root, { type: "investigations", id: "one-by-one", slug: next, hash: (await readArt(root)).hash });
    expect(result).toMatchObject({ ok: true, written: true });
    expect(lineDiff(before, await readArtText())).toEqual({ added: [`    "one-by-one": "${next}",`], removed: [`    "one-by-one": "${current}",`] });
  });

  it("Default removes the uses entry, so the app falls back", async () => {
    const before = await readArtText();
    const result = await saveArtUse(root, { type: "investigations", id: "again-and-again", slug: null, hash: (await readArt(root)).hash });
    expect(result).toMatchObject({ ok: true, written: true, slug: null });
    expect(Object.hasOwn(await uses(), "again-and-again")).toBe(false);
    const diff = lineDiff(before, await readArtText());
    expect(diff.added).toEqual([]);
    expect(diff.removed).toEqual([expect.stringContaining('"again-and-again"')]);
    if (result.ok) expect(Object.hasOwn(result.art.uses, "again-and-again")).toBe(false);
  });

  it("writes nothing when the painting is already the one chosen", async () => {
    const before = await readArtText();
    const current = (await uses())["one-by-one"];
    expect(await saveArtUse(root, { type: "investigations", id: "one-by-one", slug: current, hash: (await readArt(root)).hash })).toMatchObject({ ok: true, written: false });
    expect(await readArtText()).toBe(before);
  });

  it("refuses an unknown painting, an unknown item, a type without paintings, Default for a section, and a stale file", async () => {
    const before = await readArtText();
    const { hash } = await readArt(root);
    const refused = [
      { type: "investigations", id: "one-by-one", slug: "no-such-painting", hash },
      { type: "investigations", id: "one-by-one", slug: "../../package", hash },
      { type: "investigations", id: "one-by-one", slug: 7 as unknown as string, hash },
      { type: "investigations", id: "no-such-study", slug: slugs[0], hash },
      { type: "connect", id: "../x", slug: slugs[0], hash },
      { type: "daily", id: "anything", slug: slugs[0], hash },
      { type: "section", id: "nowhere", slug: slugs[0], hash },
      { type: "section", id: "home", slug: null, hash },
      { type: "investigations", id: "one-by-one", slug: slugs[5], hash: "0000000000000000" },
    ];
    for (const request of refused) expect((await saveArtUse(root, request)).ok, JSON.stringify(request)).toBe(false);
    expect(await saveArtUse(root, null as never)).toMatchObject({ ok: false });
    expect(await readArtText()).toBe(before);
  });

  it("sets a section's painting", async () => {
    const result = await saveArtUse(root, { type: "section", id: "journal", slug: slugs[0], hash: (await readArt(root)).hash });
    expect(result).toMatchObject({ ok: true, written: true });
    expect((await uses()).journal).toBe(slugs[0]);
  });
});

describe("Advent doors", () => {
  it("change a door's painting in place, touching only that line", async () => {
    const before = await readArtText();
    const current = (await uses())["advent:7"];
    expect(current).toBeDefined();
    const next = slugs.find((slug) => slug !== current)!;
    const result = await saveArtUse(root, { type: "advent", id: "7", slug: next, hash: (await readArt(root)).hash });
    expect(result).toMatchObject({ ok: true, written: true, target: { use: "advent:7", title: "December 7" } });
    expect(lineDiff(before, await readArtText())).toEqual({ added: [`    "advent:7": "${next}",`], removed: [`    "advent:7": "${current}",`] });
  });

  it("refuse Default, days outside 1 to 25, other spellings, and unknown paintings", async () => {
    const before = await readArtText();
    const { hash } = await readArt(root);
    const refused = [
      { type: "advent", id: "7", slug: null, hash },
      { type: "advent", id: "25", slug: null, hash },
      ...["0", "26", "31", "07", "-1", "1.5", " 7", "7 ", "advent:7", "", "x"].map((id) => ({ type: "advent", id, slug: slugs[0], hash })),
      { type: "advent", id: 7 as unknown as string, slug: slugs[0], hash },
      { type: "advent", id: "7", slug: "no-such-painting", hash },
      { type: "section", id: "advent:7", slug: slugs[0], hash },
    ];
    for (const request of refused) expect((await saveArtUse(root, request)).ok, JSON.stringify(request)).toBe(false);
    expect(await readArtText()).toBe(before);
  });

  it("set door 1 and door 25", async () => {
    let { hash } = await readArt(root);
    for (const id of ["1", "25"]) {
      const result = await saveArtUse(root, { type: "advent", id, slug: slugs[1], hash });
      expect(result.ok, id).toBe(true);
      if (result.ok) hash = result.art.hash;
      expect((await uses())[`advent:${id}`]).toBe(slugs[1]);
    }
  });
});

describe("painting images", () => {
  it("reads only <slug>-600/-1200.webp regular files from public/art", async () => {
    expect(await readArtImage(root, `${slugs[0]}-600.webp`)).toEqual(FAKE_WEBP);
    expect(await readArtImage(root, `${slugs[0]}-1200.webp`)).toEqual(FAKE_WEBP);
    for (const name of [`${slugs[5]}-600.webp`, `${slugs[0]}-300.webp`, `${slugs[0]}-600.png`, `${slugs[0].toUpperCase()}-600.webp`, "../../package.json", "..%2f..%2fpackage-600.webp", `../art/${slugs[0]}-600.webp`, "", `${slugs[0]}-600.webp/`]) {
      expect(await readArtImage(root, name), name).toBeNull();
    }
    await symlink(path.join(root, "package.json"), path.join(root, "public/art", "linked-600.webp"));
    expect(await readArtImage(root, "linked-600.webp")).toBeNull();
  });
});

// --- Over HTTP -------------------------------------------------------------------------

interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

function call(port: number, method: string, url: string, headers: Record<string, string>, body?: unknown): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : JSON.stringify(body);
    const req = httpRequest({ host: "127.0.0.1", port, method, path: url, headers: { ...headers, ...(data ? { "Content-Type": "application/json" } : {}) } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end(data);
  });
}
const json = (reply: Reply) => JSON.parse(reply.body.toString("utf8")) as Record<string, unknown>;

/** Serves the editor with options made once the port is known (local mode checks Host against it). */
async function serve(make: (port: number) => EditorOptions): Promise<number> {
  const ready: { handler?: ReturnType<typeof createEditorHandler> } = {};
  server = createServer((req, res) => void ready.handler!(req, res));
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  ready.handler = createEditorHandler(make(port));
  return port;
}

const local = (port: number): EditorOptions => ({ mode: "local", root, port, appUrl: "http://localhost:3000", page: async () => "<!doctype html>", log: () => {} });
const hostedOptions = (): HostedOptions => ({
  mode: "hosted",
  root,
  host: HOST,
  users: ["softlocked"],
  appUrl: "https://gospellabs-test.example.test",
  author: DEFAULT_AUTHOR,
  branch: "content",
  page: async () => "<!doctype html>",
  log: () => {},
});

describe("the image route", () => {
  it("serves allowed names as image/webp, lets the page load them, and refuses everything else", async () => {
    const port = await serve(local);
    const headers = { Host: `127.0.0.1:${port}` };
    const ok = await call(port, "GET", `/art/${slugs[0]}-600.webp`, headers);
    expect(ok.status).toBe(200);
    expect(ok.headers["content-type"]).toBe("image/webp");
    expect(ok.headers["x-content-type-options"]).toBe("nosniff");
    expect(ok.body).toEqual(FAKE_WEBP);
    expect((await call(port, "GET", "/", headers)).headers["content-security-policy"]).toContain("img-src 'self'");
    for (const url of [
      "/art/../package.json",
      "/art/..%2fpackage.json",
      "/art/%2e%2e/package.json",
      "/art/%2e%2e%2fpackage-600.webp",
      "/art//etc/passwd",
      `/art/${slugs[0]}-600.webp/..`,
      `/art/${slugs[0]}-601.webp`,
      `/art/${slugs[5]}-600.webp`,
      "/public/art/x-600.webp",
      "/art/",
    ]) {
      const reply = await call(port, "GET", url, headers);
      expect(reply.status, url).toBe(404);
      expect(reply.body.toString(), url).not.toContain("secret");
    }
    expect((await call(port, "POST", `/art/${slugs[0]}-600.webp`, headers)).status).toBe(404);
    expect((await call(port, "GET", `/art/${slugs[0]}-600.webp`, { Host: "evil.example.test" })).status).toBe(403);
  });

  it("needs the same sign-in as everything else in hosted mode", async () => {
    git("init", "--quiet", "--initial-branch=content");
    git("add", "-A");
    git("commit", "--quiet", "-m", "Initial content");
    const port = await serve(hostedOptions);
    const url = `/art/${slugs[0]}-1200.webp`;
    expect((await call(port, "GET", url, { Host: HOST })).status).toBe(403);
    expect((await call(port, "GET", url, { Host: HOST, "Remote-User": "mallory" })).status).toBe(403);
    expect((await call(port, "GET", url, { Host: "other.example.test", "Remote-User": "softlocked" })).status).toBe(403);
    const ok = await call(port, "GET", url, { Host: HOST, "Remote-User": "softlocked" });
    expect(ok.status).toBe(200);
    expect(ok.headers["content-type"]).toBe("image/webp");
  });
});

describe("hosted mode: a painting save is a commit", () => {
  beforeEach(() => {
    git("init", "--quiet", "--initial-branch=content");
    git("add", "-A");
    git("commit", "--quiet", "-m", "Initial content");
  });
  const signedIn = { Host: HOST, "Remote-User": "softlocked" };
  const writeHeaders = { ...signedIn, Origin: `https://${HOST}` };

  it("commits only src/content/art.json, as the editor's author", async () => {
    const port = await serve(hostedOptions);
    const art = json(await call(port, "GET", "/api/art", signedIn)) as { hash: string };
    const reply = await call(port, "POST", "/api/art-use", writeHeaders, { type: "connect", id: "it-is-written", slug: slugs[2], hash: art.hash });
    expect(reply.status).toBe(200);
    expect(json(reply)).toMatchObject({ ok: true, written: true, commit: { subject: `Set the painting for connect it-is-written: ${slugs[2]}` } });
    expect(git("show", "--name-only", "--format=", "HEAD").trim()).toBe(ART_FILE);
    expect(git("log", "-1", "--format=%an <%ae>%n%B").trim()).toBe(`SoftLocked Live Editor <editor@softlockedlive.com>\nSet the painting for connect it-is-written: ${slugs[2]}\n\nSaved by softlocked in the content editor.`);
    expect(git("status", "--porcelain")).toBe("");

    const next = json(reply).art as { hash: string };
    const back = await call(port, "POST", "/api/art-use", writeHeaders, { type: "connect", id: "it-is-written", slug: null, hash: next.hash });
    expect(json(back)).toMatchObject({ ok: true, commit: { subject: "Use the default painting for connect it-is-written" } });
    expect(git("show", "--name-only", "--format=", "HEAD").trim()).toBe(ART_FILE);
    expect(git("rev-list", "--count", "HEAD").trim()).toBe("3");
    // Back where it started.
    expect(git("diff", "HEAD~2", "--stat").trim()).toBe("");
  });

  it("refuses without sign-in or the right Origin, and commits nothing when the save is refused", async () => {
    const port = await serve(hostedOptions);
    const { hash } = json(await call(port, "GET", "/api/art", signedIn)) as { hash: string };
    const save = { type: "investigations", id: "one-by-one", slug: slugs[4], hash };
    expect((await call(port, "POST", "/api/art-use", { Host: HOST, Origin: `https://${HOST}` }, save)).status).toBe(403);
    expect((await call(port, "POST", "/api/art-use", { ...signedIn, Origin: "https://evil.example.test" }, save)).status).toBe(403);
    expect((await call(port, "POST", "/api/art-use", signedIn, save)).status).toBe(403);
    expect((await call(port, "GET", "/api/art", { Host: HOST })).status).toBe(403);
    expect((await call(port, "POST", "/api/art-use", writeHeaders, { ...save, slug: "nope" })).status).toBe(422);
    expect(git("rev-list", "--count", "HEAD").trim()).toBe("1");
    expect(git("status", "--porcelain")).toBe("");
  });

  it("commits an Advent door's painting as art.json alone", async () => {
    const port = await serve(hostedOptions);
    const { hash } = json(await call(port, "GET", "/api/art", signedIn)) as { hash: string };
    const reply = await call(port, "POST", "/api/art-use", writeHeaders, { type: "advent", id: "12", slug: slugs[3], hash });
    expect(json(reply)).toMatchObject({ ok: true, commit: { subject: `Set the painting for Advent door 12: ${slugs[3]}` } });
    expect(git("show", "--name-only", "--format=", "HEAD").trim()).toBe(ART_FILE);
    expect(git("status", "--porcelain")).toBe("");
    const refused = await call(port, "POST", "/api/art-use", writeHeaders, { type: "advent", id: "12", slug: null, hash: (json(reply).art as { hash: string }).hash });
    expect(refused.status).toBe(422);
    expect(git("rev-list", "--count", "HEAD").trim()).toBe("2");
  });

  it("refuses to write when the working tree isn't clean", async () => {
    const port = await serve(hostedOptions);
    const { hash } = json(await call(port, "GET", "/api/art", signedIn)) as { hash: string };
    await writeFile(path.join(root, "stray.txt"), "x");
    const reply = await call(port, "POST", "/api/art-use", writeHeaders, { type: "investigations", id: "one-by-one", slug: slugs[4], hash });
    expect(reply.status).toBe(409);
    expect(git("rev-list", "--count", "HEAD").trim()).toBe("1");
  });
});
