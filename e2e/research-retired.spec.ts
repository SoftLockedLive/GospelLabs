/**
 * My research was retired in 4.2. Its old pages show a short notice; only a device with saved research gets
 * "Export your old research", which downloads a full backup with that research in it. Saved research is
 * never deleted, and no other page links to My research.
 */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { RECORD_FROM_1_1 } from "../src/persistence/legacy-fixtures";
import { getRawRecord, seedResearch } from "./helpers";

const OLD_PAGES = ["/library", "/investigations/new", "/investigations/view", `/investigations/view?id=${RECORD_FROM_1_1.id}`];

test("the old pages say My research was retired, with no export when nothing is saved", async ({ page }) => {
  for (const path of OLD_PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "My research was retired" }), path).toBeVisible();
    await expect(page.getByRole("link", { name: "Start Personal Study" }), path).toBeVisible();
    await expect(page.getByRole("button", { name: "Export your old research" }), path).toHaveCount(0);
  }
  await page.getByRole("link", { name: "Start Personal Study" }).click();
  await expect(page).toHaveURL("/study/personal");
});

test("saved research can be exported from every old page, and is never deleted", async ({ page }, testInfo) => {
  await seedResearch(page, RECORD_FROM_1_1);

  for (const path of OLD_PAGES) {
    await page.goto(path);
    await expect(page.getByText("Your old research is still saved here."), path).toBeVisible();
    await expect(page.getByRole("button", { name: "Export your old research" }), path).toBeVisible();
  }

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export your old research" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^gospel-labs-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = testInfo.outputPath("old-research.json");
  await download.saveAs(path);
  const backup = JSON.parse(readFileSync(path, "utf8"));
  expect(backup).toMatchObject({ format: "gospel-labs-backup", version: 5 });
  expect(backup.investigations).toEqual([RECORD_FROM_1_1]);
  await expect(page.getByText("Saved to a backup file. Keep it somewhere safe.")).toBeVisible();

  // Nothing was changed or deleted.
  expect(await getRawRecord(page, RECORD_FROM_1_1.id)).toEqual(RECORD_FROM_1_1);
  await page.goto("/settings/data");
  await expect(page.getByRole("list", { name: "Saved on this device" }).getByRole("listitem").first()).toHaveText("1 research project");
});

test("My research is gone from Study, Home, and the navigation; the Notebook says where to export it", async ({ page }) => {
  await seedResearch(page, RECORD_FROM_1_1);
  for (const path of ["/", "/study", "/notebook", "/notebook?view=journal", "/questions", "/questions/born-again"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first(), path).toBeVisible();
    await expect(page.getByRole("link", { name: /My research|research project/i }), path).toHaveCount(0);
    await expect(page.getByRole("button", { name: /research project/i }), path).toHaveCount(0);
    await expect(page.locator('a[href^="/library"], a[href^="/investigations/"]').filter({ hasNotText: "Export it" }), path).toHaveCount(0);
  }
  // Nothing from the research shows in the Journal.
  await page.goto("/notebook?view=journal");
  await expect(page.getByText(RECORD_FROM_1_1.christReflection["learned-about-christ"])).toHaveCount(0);

  await page.goto("/notebook");
  await page.getByRole("link", { name: "Export it" }).click();
  await expect(page).toHaveURL("/library");
  await expect(page.getByRole("button", { name: "Export your old research" })).toBeVisible();
});
