import { readFileSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { BACKUP_FROM_1_0, RECORD_FROM_1_0, RECORD_FROM_1_0_AS_READ, RECORD_FROM_1_1 } from "../src/persistence/legacy-fixtures";
import { seedResearch } from "./helpers";

async function exportBackup(page: Page, path: string) {
  await page.goto("/settings/data");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export backup" }).click(),
  ]);
  await download.saveAs(path);
  return JSON.parse(readFileSync(path, "utf8"));
}

async function importBackup(page: Page, path: string) {
  await page.goto("/settings/data");
  await page.locator('input[type="file"]').setInputFiles(path);
  await page.getByRole("dialog", { name: "Import backup" }).getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByText(/^Imported:/)).toBeVisible();
}

const byId = <T extends { id: string }>(list: readonly T[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));

// My research was retired in 4.2; the research it saved must still survive every backup exactly.
test("a 1.0 backup imports, and every 1.1 field survives export and import", async ({ page }, testInfo) => {
  // A backup exported by Gospel Labs 1.0.
  const fromV1 = testInfo.outputPath("from-1.0.json");
  writeFileSync(fromV1, BACKUP_FROM_1_0);
  await importBackup(page, fromV1);

  // And research using every 1.1 feature (connections, insights, challenges, trails, reflection).
  await seedResearch(page, RECORD_FROM_1_1);

  const first = await exportBackup(page, testInfo.outputPath("first.json"));
  expect(first.version).toBe(5);
  const legacyAsExported = { ...RECORD_FROM_1_0_AS_READ, dataVersion: 2 };
  const expected: { id: string }[] = [legacyAsExported, RECORD_FROM_1_1];
  expect(byId(first.investigations)).toEqual(byId(expected));
  expect(first.investigations.find((i: { id: string }) => i.id === RECORD_FROM_1_0.id).claims).toEqual(RECORD_FROM_1_0.claims);

  // Delete everything, restore from that export, and export again: nothing changes.
  await page.getByRole("button", { name: "Delete all data" }).click();
  const deleteDialog = page.getByRole("dialog", { name: "Delete all data?" });
  await deleteDialog.getByRole("checkbox", { name: /I understand/ }).check();
  await deleteDialog.getByRole("button", { name: "Delete everything" }).click();
  await expect(
    page.getByRole("list", { name: "Saved on this device" }).getByRole("listitem").first(),
  ).toHaveText("0 research projects");
  await importBackup(page, testInfo.outputPath("first.json"));
  const second = await exportBackup(page, testInfo.outputPath("second.json"));
  expect(byId(second.investigations)).toEqual(byId(first.investigations));
  expect(second.study).toEqual(first.study);
});
