/**
 * 4.1's navigation and Home: four tabs (Home, Connect, Study, Notebook), Settings behind an icon, a Study hub
 * that links every mode, the name Home greets you by, and What's new at the bottom of Home. Every older page
 * keeps its address.
 */
import { expect, test } from "@playwright/test";
import changelog from "@/content/changelog.json";

test("the Study tab shows the four ways, each tool inside the way it belongs to", async ({ page }) => {
  await page.goto("/study");
  // No separate "More ways in": Character of Christ sits in Guided studies; Explorer, Questions, and Map in Read & reflect.
  await expect(page.getByRole("heading", { name: "More ways in" })).toHaveCount(0);
  const guided = page.getByRole("list", { name: "More in Guided studies" });
  await expect(guided.getByRole("link")).toHaveText(["Character of Christ"]);
  const reflect = page.getByRole("list", { name: "More in Read & reflect" });
  await expect(reflect.getByRole("link")).toHaveText(["Scripture Explorer", "Question Bank", "Discovery Map"]);
  await expect(page.locator("main").getByRole("list", { name: /^More in / })).toHaveCount(2);
});

test("the Study tab links every way to study, and each opens its page", async ({ page }) => {
  // 4.4: the four modes, named by what you do; their tools are inside them.
  const links: [RegExp, RegExp][] = [
    [/^Puzzles/, /\/study\/puzzles$/],
    [/^Guided studies/, /\/investigate$/],
    [/^Case files/, /\/study\/cases$/],
    [/^Read & reflect/, /\/study\/personal$/],
    [/^Scripture Explorer/, /\/explore$/],
    [/^Question Bank/, /\/questions$/],
    [/^Discovery Map/, /\/map$/],
    [/^Character of Christ/, /\/character$/],
  ];
  for (const [name, url] of links) {
    await page.goto("/study");
    await expect(page.getByRole("heading", { level: 1, name: "Study" })).toBeVisible();
    await page.locator("main").getByRole("link", { name }).click();
    await expect(page).toHaveURL(url);
    await expect(page.locator("main h1").first()).toBeVisible();
  }
});

test("every older page still opens at its own address", async ({ page }) => {
  for (const path of ["/investigate", "/explore", "/character", "/connect", "/notebook", "/map", "/questions", "/library", "/investigations/new", "/investigations/view", "/daily", "/daily/history", "/settings/study"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("main h1").first(), path).toBeVisible();
  }
});

test("Home greets you by the name set in Settings › Profile", async ({ page }) => {
  await page.goto("/");
  const greeting = page.getByRole("region", { name: /^Search the scriptures/ }).locator(".kicker").first();
  // The greeting is written on the page's top line, with the date at its far end (2026-12-07).
  await expect(greeting).toContainText(/^Good (morning|afternoon|evening)[A-Z]/);

  await page.goto("/settings");
  await page.getByRole("link", { name: /^Profile/ }).click();
  await expect(page).toHaveURL("/settings/profile");
  await page.getByRole("textbox", { name: /Your name/ }).fill("Sam");
  await page.goto("/");
  await expect(greeting).toContainText(/^Good (morning|afternoon|evening), Sam[A-Z]/);

  // Clearing it goes back to the plain greeting.
  await page.goto("/settings/profile");
  await page.getByRole("textbox", { name: /Your name/ }).fill("");
  await page.goto("/");
  await expect(greeting).not.toContainText("Sam");
});

test("What's new on Home opens the latest release's notes", async ({ page }) => {
  const latest = changelog.releases.find((release) => release.kind !== "patch")!;
  await page.goto("/");
  const section = page.getByRole("region", { name: "What’s new" });
  await section.getByRole("button", { name: new RegExp(latest.title) }).click();
  const sheet = page.getByRole("dialog", { name: /^What’s new in/ });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText(latest.highlights[0]);
  await sheet.getByRole("link", { name: "Earlier updates" }).click();
  await expect(page).toHaveURL("/settings/about");
});

test("phones show the Settings icon on the four main places only", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The sidebar always has it on large screens.");
  for (const path of ["/", "/connect", "/study", "/notebook"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Settings", exact: true }), path).toBeVisible();
  }
  await page.goto("/investigate");
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
});
