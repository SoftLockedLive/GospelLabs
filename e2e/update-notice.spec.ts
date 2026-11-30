import { expect, test, type Page } from "@playwright/test";
import { CARD_FROM_2_0 } from "../src/persistence/legacy-fixtures";
import { putStoredRecord } from "./study-raw-storage";

const notice = (page: Page) => page.getByRole("status").filter({ hasText: "A new version of Gospel Labs is available." });

test("the deployed build's manifest matches the running app, and a different one is noticed", async ({ page }) => {
  // The built /version.json carries the same build id the app was compiled with: no notice.
  const checked = page.waitForResponse((response) => response.url().includes("/version.json"));
  await page.goto("/");
  const response = await checked;
  expect(response.status()).toBe(200);
  expect(response.request().url()).toMatch(/\/version\.json\?t=\d+$/); // unique URL: no cache can answer
  await page.waitForTimeout(1_000); // give the check time to finish before asserting a negative
  await expect(notice(page)).toHaveCount(0);

  // With the service worker in control, the manifest still comes from the network, never a cache:
  // a different deployed build is noticed when the tab is shown again.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await page.route("**/version.json*", (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ version: "a-newer-build" }) }),
  );
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(notice(page)).toBeVisible();
});

test("a newer deployment is announced, and updating saves work before reloading", async ({ page }) => {
  // A Discovery Card whose notes autosave, and a passage to highlight.
  await page.goto("/settings/data");
  await expect(page.getByRole("list", { name: "Saved on this device" })).toBeVisible();
  await putStoredRecord(page, "discoveries", CARD_FROM_2_0);
  // Pretend a different build has been deployed.
  await page.route("**/version.json*", (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ version: "a-newer-build" }) }),
  );

  // An unfinished highlight note blocks the reload until the user decides.
  await page.goto("/explore/he-will-take-upon-him");
  await expect(notice(page)).toBeVisible();
  const word = page.getByRole("group", { name: /words you can highlight$/ }).locator('[data-verse="11"]').getByRole("button", { name: "suffering", exact: true });
  await expect(word).toBeEnabled();
  await word.click();
  await page.getByRole("region", { name: /^New highlight/ }).getByRole("textbox", { name: /^Note/ }).fill("Half-written");
  await notice(page).getByRole("button", { name: "Update now" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "An unfinished form is open (New highlight)" })).toBeVisible();

  // Edits still waiting for autosave are saved first, then the page reloads.
  await page.goto(`/notebook?card=${CARD_FROM_2_0.id}`);
  await expect(notice(page)).toBeVisible();
  const notes = page.getByRole("textbox", { name: /Your note/ });
  await notes.fill("Typed just before updating");
  const reloaded = page.waitForEvent("load");
  await notice(page).getByRole("button", { name: "Update now" }).click();
  await reloaded;
  await expect(notes).toHaveValue("Typed just before updating");
});

test("from 2.1, the notice names the new release and its title, leaving what changed to What's new", async ({ page }) => {
  await page.goto("/");
  await page.route("**/version.json*", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ version: "a-newer-build", release: "9.9.0", title: "Something new", highlights: ["First change", "Second change"] }),
    }),
  );
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const announced = page.getByRole("status").filter({ hasText: "Gospel Labs 9.9.0 is available: Something new." });
  await expect(announced).toBeVisible();
  // What changed is shown by What's new right after the reload, so the notice doesn't list it too.
  await expect(announced.getByRole("listitem")).toHaveCount(0);
  await expect(announced.getByRole("button", { name: "Update now" })).toBeVisible();
});
