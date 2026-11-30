/**
 * Offline and private: after a first visit online, the 2.0 pages open
 * offline (every investigation, passage, and attribute is cached by the
 * service worker) and an investigation can be studied without a connection.
 * During a full study session nothing is requested from anywhere but this
 * site: no analytics, no fonts or scripts from elsewhere, and no AI service.
 */
import { expect, test, type Request } from "@playwright/test";
import { completeInvestigation, investigation, pathSteps, readStore, solveStep, startInvestigation, stepArticle } from "./study-helpers";
import type { StudyProgress } from "@/domain/study/user-data";
import { artFor, connectArtUse } from "@/lib/art";
import { artFiles } from "@/lib/art-files";
import { listConnectSessions } from "@/lib/study-content";

test("after the first visit, the study pages open offline and an investigation can be studied", async ({ page, context, browserName }) => {
  test.skip(browserName === "firefox", "Playwright can't emulate offline service-worker requests in Firefox");
  await page.goto("/");
  // The service worker activates once it has cached the app shell and every content page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await context.setOffline(true);
  const pages = [
    { path: "/investigate/one-by-one", heading: "One by One" },
    { path: "/explore/he-will-take-upon-him", heading: "He will take upon Him" },
    { path: "/character/meekness", heading: "Meekness" },
    { path: "/connect", heading: "Connect with Christ" },
    { path: "/notebook", heading: "Notebook" },
    { path: "/settings/about", heading: "About Gospel Labs" },
    { path: "/map", heading: "Discovery Map" },
    { path: "/investigate/families-beyond-the-veil", heading: "Loved Ones Beyond the Veil" },
    // 4.4: Puzzles (a pack puzzle comes from the same cached page) and a case file.
    { path: "/study/puzzles?puzzle=lazarus-come-forth", heading: "Verse detective" },
    { path: "/study/cases/why-parables", heading: "Why did Jesus teach in parables?" },
  ];
  for (const { path, heading } of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  await expect(page.getByText("You’re offline.")).toBeVisible();

  // Study offline: begin, answer, move on, and resume after a reload.
  const inv = investigation("one-by-one");
  const steps = pathSteps(inv);
  await startInvestigation(page, inv.id, { difficulty: "easy" });
  await solveStep(page, steps[0], "easy");
  await expect(stepArticle(page, steps[1])).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: `Resume · step 2 of ${steps.length}` }).click();
  await expect(stepArticle(page, steps[1])).toBeVisible();
  // Scripture Explorer works offline too.
  await page.goto("/explore/he-will-take-upon-him");
  const words = page.getByRole("group", { name: /words you can highlight/ });
  await words.locator('[data-verse="12"]').getByRole("button", { name: "succor", exact: true }).click();
  await page.getByRole("button", { name: "Save highlight" }).click();
  await expect(page.getByRole("region", { name: /^Your highlights/ }).getByRole("listitem")).toHaveCount(1);

  await context.setOffline(false);
  await page.goto(`/investigate/${inv.id}`);
  await expect(page.getByRole("button", { name: `Resume · step 2 of ${steps.length}` })).toBeVisible();
  const [progress] = await readStore<StudyProgress>(page, "studyProgress");
  expect(progress.steps[steps[0].id]?.status).toBe("complete");
});

test("a Connect moment opened offline shows its painting", async ({ page, context, browserName }) => {
  test.skip(browserName === "firefox", "Playwright can't emulate offline service-worker requests in Firefox");
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Every painting in use has its 600 file downloaded ahead, in the painting cache that's kept across deployments.
  const { ahead } = artFiles();
  expect(ahead.length).toBeGreaterThan(0);
  const missing = await page.evaluate(async (urls) => {
    const art = await caches.open("gospel-labs-art");
    const found = await Promise.all(urls.map(async (url) => !!(await art.match(url))));
    return urls.filter((_, index) => !found[index]);
  }, ahead);
  expect(missing, "paintings not cached ahead").toEqual([]);
  // The 1200 files wait until one is shown.
  expect(await page.evaluate(async () => (await (await caches.open("gospel-labs-art")).keys()).filter((r) => r.url.endsWith("-1200.webp")).length)).toBe(0);

  await context.setOffline(true);
  const paired = listConnectSessions().find((s) => artFor(connectArtUse(s.id)))!;
  await page.goto(`/connect?session=${paired.id}`);
  const image = page.getByRole("main").getByRole("article").getByRole("figure").getByRole("img");
  await expect(image).toBeVisible();
  // Whichever size the browser asks for: a 1200 file never shown online falls back to the 600 one.
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await context.setOffline(false);
});

test("paintings are kept across a deployment, and ones it dropped are removed", async ({ page, browserName }) => {
  test.skip(browserName === "firefox", "Playwright can't inspect service-worker caches reliably in Firefox");
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const { ahead } = artFiles();
  // A painting from an older build, then a new worker installs and activates as a deployment would.
  const result = await page.evaluate(async (first) => {
    const art = await caches.open("gospel-labs-art");
    await art.put("/art/retired-painting-600.webp", new Response("old", { headers: { "Content-Type": "image/webp" } }));
    // Marks the kept copy of a current painting, to tell whether the next worker downloads it again.
    const before = await art.match(first);
    if (before) await art.put(first, new Response(await before.blob(), { headers: { "Content-Type": "image/webp", "X-Kept": "yes" } }));
    const registration = await navigator.serviceWorker.register("/sw.js?v=e2e-next-deploy", { scope: "/" });
    const worker = registration.installing || registration.waiting || registration.active;
    await new Promise<void>((resolve) => {
      if (!worker || worker.state === "activated") return resolve();
      worker.addEventListener("statechange", () => worker.state === "activated" && resolve());
    });
    const names = await caches.keys();
    const kept = await art.match(first);
    return { names, kept: kept ? kept.headers.get("X-Kept") : null, retired: !!(await art.match("/art/retired-painting-600.webp")) };
  }, ahead[0]);
  expect(result.names).toContain("gospel-labs-art");
  expect(result.names.filter((name) => name.startsWith("gospel-labs-pages-"))).toEqual(["gospel-labs-pages-e2e-next-deploy"]);
  // Not downloaded again: the same response is still there.
  expect(result.kept).toBe("yes");
  expect(result.retired).toBe(false);
});

test("a full study session makes no requests to any other site, and nothing is labeled AI-generated", async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const requests: string[] = [];
  const record = (request: Request) => requests.push(request.url());
  context.on("request", record);

  await completeInvestigation(page, "again-and-again", { difficulty: "medium" });
  await expect(page.getByRole("main")).not.toContainText("AI-generated");
  await page.getByRole("link", { name: "Open in Notebook" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "See on Map", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Discovery Map" })).toBeVisible();
  await page.goto("/explore/he-will-take-upon-him");
  await page.getByRole("tab", { name: "Key words" }).click();
  await page.goto("/character/meekness");
  await page.getByRole("region", { name: "Words to know" }).getByRole("button").first().click();
  await page.goto("/connect");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.goto("/settings/privacy");
  await expect(page.getByText("Nothing you write is ever sent to an AI.")).toBeVisible();
  // Opening Account without signing in contacts nothing either.
  await page.goto("/settings/account");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();

  context.off("request", record);
  expect(requests.length).toBeGreaterThan(10);
  const elsewhere = requests.filter((url) => !url.startsWith(`${origin}/`) && !url.startsWith("data:") && !url.startsWith("blob:"));
  expect(elsewhere, "Requests to other sites").toEqual([]);
});
