/**
 * Accounts and sync, end to end, against a throwaway PocketBase built from the
 * account server's repo (its migrations and hooks), so the real access rules,
 * stale-write rule, and rate limits apply.
 *
 * Opt-in, because it needs that repo and starts a server:
 *   E2E_ACCOUNT_REPO=~/code/web/softlocked-account npx playwright test account-sync
 *
 * The app talks to https://account.softlockedlive.com (allowed by the
 * Content-Security-Policy); each browser context routes those requests to the
 * local server, which allows this test's origin for CORS (--origins).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { readStore } from "./study-helpers";

const REPO = process.env.E2E_ACCOUNT_REPO;
const PB_PORT = Number(process.env.E2E_ACCOUNT_PORT ?? 8099);
const PB = `http://127.0.0.1:${PB_PORT}`;
const ACCOUNT = "https://account.softlockedlive.com";

test.skip(!REPO, "Set E2E_ACCOUNT_REPO to the softlocked-account repo to run the account tests.");
// One account, one server, and a sequence of steps across two devices.
test.describe.configure({ mode: "serial" });

let server: ChildProcess | undefined;
let dir = "";

test.beforeAll(async ({ baseURL }, testInfo) => {
  // Once is enough: the server and the account are shared.
  test.skip(testInfo.project.name !== "desktop", "Runs in the desktop project only.");
  dir = mkdtempSync(join(tmpdir(), "gl-account-e2e-"));
  server = spawn(
    join(REPO!, "bin/pocketbase"),
    [
      "serve",
      `--http=127.0.0.1:${PB_PORT}`,
      `--dir=${dir}`,
      `--migrationsDir=${join(REPO!, "pb_migrations")}`,
      `--hooksDir=${join(REPO!, "pb_hooks")}`,
      `--origins=${new URL(baseURL!).origin}`,
    ],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${PB}/api/health`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("PocketBase didn't start");
});

test.afterAll(() => {
  server?.kill();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

/** A device: its own browser context (its own storage), talking to the local server. */
async function device(context: BrowserContext): Promise<Page> {
  await context.route(`${ACCOUNT}/**`, async (route) => {
    const response = await route.fetch({ url: route.request().url().replace(ACCOUNT, PB) });
    await route.fulfill({ response });
  });
  return context.newPage();
}

const EMAIL = `learner-${Date.now()}@test.local`;
const PASSWORD = "faith hope charity";
const status = (page: Page) => page.getByTestId("sync-status");

async function signIn(page: Page, create: boolean) {
  await page.goto("/settings/account");
  if (create) await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: create ? "Create account" : "Sign in", exact: true }).click();
  await expect(page.getByText(`Signed in as ${EMAIL}`)).toBeVisible();
  await expect(status(page)).toHaveText("Synced just now.");
}

async function writeJournal(page: Page, text: string) {
  await page.goto("/notebook?view=journal");
  const write = page.getByRole("form", { name: "Write in your journal" });
  await write.getByRole("textbox", { name: "Your entry" }).fill(text);
  await write.getByRole("button", { name: "Save to journal" }).click();
  await expect(page.getByText(text)).toBeVisible();
}

async function syncNow(page: Page) {
  await page.goto("/settings/account");
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(status(page)).toHaveText("Synced just now.");
}

test("sign up, sync to a second device, and sign out keeping the data", async ({ browser, baseURL }, testInfo) => {
  // Contexts made here don't get the config's options by themselves.
  const options = { baseURL, storageState: testInfo.project.use.storageState, timezoneId: "UTC" };
  const laptopContext = await browser.newContext(options);
  const phoneContext = await browser.newContext(options);
  const laptop = await device(laptopContext);
  const phone = await device(phoneContext);

  // Before any account: data and a setting on the laptop.
  await writeJournal(laptop, "Written before signing up.");
  await laptop.goto("/settings/profile");
  await laptop.getByLabel("Your name").fill("Sam");

  // The phone has its own entry, which its first sign-in must keep.
  await writeJournal(phone, "Written on the phone first.");

  await signIn(laptop, true);
  await signIn(phone, false);
  await phone.goto("/notebook?view=journal");
  await expect(phone.getByText("Written before signing up.")).toBeVisible();
  await expect(phone.getByText("Written on the phone first.")).toBeVisible();
  await phone.goto("/settings/profile");
  await expect(phone.getByLabel("Your name")).toHaveValue("Sam");

  // The phone's entry reaches the laptop.
  await syncNow(laptop);
  await laptop.goto("/notebook?view=journal");
  await expect(laptop.getByText("Written on the phone first.")).toBeVisible();

  // A new entry syncs by itself shortly after it's written.
  await writeJournal(laptop, "Written while signed in.");
  await expect
    .poll(async () => {
      await phone.goto("/settings/account");
      await phone.getByRole("button", { name: "Sync now" }).click();
      await expect(status(phone)).toHaveText("Synced just now.");
      return (await readStore<{ text: string }>(phone, "journal")).map((entry) => entry.text);
    }, { timeout: 20_000 })
    .toContain("Written while signed in.");

  // Signing out keeps everything on the device.
  await phone.goto("/settings/account");
  await phone.getByRole("button", { name: "Sign out" }).click();
  await expect(phone.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await phone.goto("/notebook?view=journal");
  await expect(phone.getByText("Written while signed in.")).toBeVisible();
  await expect(phone.getByText("Written on the phone first.")).toBeVisible();
  expect(await phone.evaluate(() => localStorage.getItem("gospel-labs:account"))).toBeNull();

  // Deleting the server copy leaves the laptop's data in place too.
  await laptop.goto("/settings/account");
  await laptop.getByRole("button", { name: "Delete my Gospel Labs data from the server" }).click();
  // Hold to confirm: a plain click does nothing.
  const hold = laptop.getByRole("dialog").getByRole("button", { name: "Hold to delete from server" });
  await hold.click();
  await expect(laptop.getByRole("dialog")).toBeVisible();
  await hold.hover();
  await laptop.mouse.down();
  await laptop.waitForTimeout(1200);
  await laptop.mouse.up();
  await expect(laptop.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  expect((await readStore(laptop, "journal")).length).toBe(3);

  await laptopContext.close();
  await phoneContext.close();
});
