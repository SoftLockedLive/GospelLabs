import { expect, test } from "@playwright/test";
import { researchRecord, seedResearch } from "./helpers";

test("keeps working offline after the first visit", async ({ page, context, browserName }) => {
  // Playwright's offline mode doesn't reach service-worker requests in Firefox: the worker still
  // gets network responses, so this test can't tell cached pages from fresh ones there.
  test.skip(browserName === "firefox", "Playwright can't emulate offline service-worker requests in Firefox");
  await page.goto("/");
  // Wait until the service worker has installed and cached the app shell.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await seedResearch(page, researchRecord("studied-offline", "Studied offline"));

  await context.setOffline(true);

  // The app shell loads from the cache and says what needs a connection.
  await page.goto("/study/personal");
  await expect(page.getByRole("heading", { level: 1, name: "Personal Study" })).toBeVisible();
  await expect(page.getByText("You’re offline.")).toBeVisible();
  await expect(page.getByText("Links to ChurchofJesusChrist.org won’t open.")).toBeVisible();

  // Old research can still be exported offline.
  await page.goto("/library");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export your old research" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^gospel-labs-backup-/);

  // The question bank is available too.
  await page.goto("/questions/born-again");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("born again");

  // Pages that were never cached show an honest offline page rather than an error.
  await page.goto("/questions/not-a-real-question");
  await expect(page.getByText("This page isn’t available offline")).toBeVisible();

  await context.setOffline(false);
});
