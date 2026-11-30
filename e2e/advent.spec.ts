/**
 * Christmas (4.5): the Advent calendar at /christmas. 25 doors, each that date's daily puzzle (read by date, so the
 * test never assumes a type): future doors locked and say when they open, today's marked, past doors open their
 * puzzle as practice, played ones show done. From December 1 to January 6 Home and Study › Puzzles link to it;
 * outside the season they don't, but the page still works.
 */
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { DAILY_TYPE_LABELS } from "@/domain/daily/schema";
import { DAILY_CONTENT } from "@/lib/daily-content";

const main = (page: Page) => page.getByRole("main");
const doors = (page: Page) => main(page).getByRole("list", { name: "Doors" });
const door = (page: Page, day: number) => doors(page).locator(`[data-door="${day}"]`);
const typeOn = (date: string) => DAILY_TYPE_LABELS[DAILY_CONTENT.puzzles.find((puzzle) => puzzle.date === date)!.type];

async function openOn(page: Page, date: string, path = "/christmas") {
  await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
  await page.goto(path);
}

/** Ends today's puzzle with Show me the answer (it counts as played). */
async function finishToday(page: Page) {
  await page.goto("/daily");
  await main(page).getByRole("button", { name: "Show me the answer" }).click();
  await main(page).getByRole("group", { name: "Show the answer?" }).getByRole("button", { name: "Show the answer" }).click();
  await expect(main(page)).toContainText("Answer shown");
}

test("on December 10: today's door is marked, past doors open, future doors are locked, played ones are done", async ({ page }) => {
  // Play December 8 on the day, then come back on the 10th.
  await openOn(page, "2026-12-08", "/");
  await finishToday(page);
  await openOn(page, "2026-12-10");

  await expect(main(page).getByRole("heading", { level: 1, name: "Advent calendar" })).toBeVisible();
  await expect(main(page).getByTestId("advent-progress")).toHaveText("Day 10 of 25");
  await expect(doors(page).locator("[data-door]")).toHaveCount(25);
  // Read in date order, though they hang scattered: December 1 is first in the list and 25 last, while on screen
  // door 1 isn't the top-left one.
  const days = await doors(page).locator("[data-door]").evaluateAll((els) => els.map((el) => el.getAttribute("data-door")));
  expect(days).toEqual(Array.from({ length: 25 }, (_, i) => String(i + 1)));
  const firstIsTopLeft = await doors(page).getByRole("listitem").evaluateAll((els) => {
    const boxes = els.map((el) => el.getBoundingClientRect());
    const top = Math.min(...boxes.map((b) => b.top));
    const left = Math.min(...boxes.filter((b) => Math.abs(b.top - top) < 1).map((b) => b.left));
    return Math.abs(boxes[0].top - top) < 1 && Math.abs(boxes[0].left - left) < 1;
  });
  expect(firstIsTopLeft).toBe(false);

  await expect(door(page, 10)).toHaveAttribute("data-state", "today");
  await expect(door(page, 10)).toHaveAccessibleName(`December 10 Today: ${typeOn("2026-12-10")}`);
  await expect(door(page, 10)).toHaveAttribute("href", "/daily");
  // Today's door is on a phone's first screen.
  await expect(door(page, 10)).toBeInViewport();

  await expect(door(page, 8)).toHaveAttribute("data-state", "played");
  await expect(door(page, 8)).toHaveAccessibleName(`December 8: ${typeOn("2026-12-08")}, done`);
  await expect(door(page, 3)).toHaveAttribute("data-state", "open");
  await expect(door(page, 3)).toHaveAttribute("href", "/daily?date=2026-12-03");

  for (const day of [11, 12, 24, 25]) {
    await expect(door(page, day)).toHaveAttribute("data-state", "locked");
  }
  await door(page, 12).click();
  await expect(main(page).getByRole("status").filter({ hasText: "Opens Dec 12" })).toBeVisible();
  await door(page, 25).click();
  await expect(main(page).getByRole("status").filter({ hasText: "Opens Dec 25" })).toBeVisible();
  await expect(page).toHaveURL(/\/christmas$/);

  // A past door opens that date's puzzle as practice.
  await door(page, 3).click();
  await expect(page).toHaveURL(/\/daily\?date=2026-12-03$/);
  await expect(main(page).getByText(/^Practice · /)).toBeVisible();
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(typeOn("2026-12-03"));

  // Today's door opens today's puzzle.
  await page.goto("/christmas");
  await door(page, 10).click();
  await expect(page).toHaveURL(/\/daily$/);
  await expect(main(page).getByText(/^Today’s puzzle/)).toBeVisible();
});

test("with motion off, a door opens at once; the season's other things are listed under the calendar", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOn(page, "2026-12-10");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
  const more = main(page).getByRole("complementary", { name: "More for Christmas" });
  await expect(more.getByRole("link")).toHaveCount(3);
  await expect(more.getByRole("link", { name: /Connect with Christ/ })).toHaveAttribute("href", "/connect");
  await expect(more.getByRole("link", { name: /Case file/ })).toHaveAttribute("href", "/study/cases/how-did-they-know");
  await expect(more.getByRole("link", { name: /Puzzle pack/ })).toHaveAttribute("href", "/study/puzzles?pack=christmas");
  await door(page, 9).click();
  await expect(page).toHaveURL(/\/daily\?date=2026-12-09$/);
});

test("on November 30 every door is locked and it starts tomorrow; Home doesn't offer it yet", async ({ page }) => {
  await openOn(page, "2026-11-30");
  await expect(main(page).getByTestId("advent-progress")).toHaveText("Starts tomorrow");
  await expect(doors(page).locator('[data-state="locked"]')).toHaveCount(25);
  await door(page, 1).click();
  await expect(main(page).getByRole("status").filter({ hasText: "Opens Dec 1" })).toBeVisible();

  await page.goto("/");
  await expect(main(page).getByRole("link", { name: /^Today’s puzzle/ })).toBeVisible();
  await expect(main(page).locator("[data-advent-entry]")).toHaveCount(0);
  await page.goto("/study/puzzles");
  await expect(main(page).getByRole("heading", { level: 2, name: "Puzzle packs" })).toBeVisible();
  await expect(main(page).locator("[data-advent-entry]")).toHaveCount(0);
});

test("in season, Home shows the calendar under today's puzzle and Study › Puzzles lists it first", async ({ page }) => {
  await openOn(page, "2026-12-12", "/");
  const entry = main(page).getByRole("link", { name: "Advent calendar · day 12 of 25" });
  await expect(entry).toBeVisible();
  const play = main(page).getByRole("link", { name: /^Today’s puzzle/ });
  expect((await entry.boundingBox())!.y).toBeGreaterThan((await play.boundingBox())!.y);
  // Not a second primary button.
  await expect(entry).not.toHaveClass(/bg-accent/);
  await entry.click();
  await expect(page).toHaveURL(/\/christmas$/);

  await page.goto("/study/puzzles");
  const packs = main(page).getByRole("heading", { level: 2, name: "Puzzle packs" }).locator("xpath=../..").getByRole("listitem");
  await expect(packs.first()).toContainText("Advent calendar");
  await expect(packs.first()).toContainText("Day 12 of 25");
});

test("after Christmas Home says every door is open; after January 6 it's gone but every door still opens", async ({ page }) => {
  await openOn(page, "2027-01-03", "/");
  await expect(main(page).getByRole("link", { name: "Advent calendar · all 25 doors open" })).toBeVisible();

  await openOn(page, "2027-01-07", "/");
  await expect(main(page).locator("[data-advent-entry]")).toHaveCount(0);
  await page.goto("/christmas");
  await expect(main(page).getByTestId("advent-progress")).toHaveText("Every door is open");
  await expect(doors(page).locator('[data-state="open"]')).toHaveCount(25);
  // Out of season, the Connect row opens the series' first moment.
  await expect(main(page).getByRole("complementary").getByRole("link", { name: /Connect with Christ/ })).toHaveAttribute("href", /^\/connect\?session=/);
});

test("the calendar opens offline", async ({ page, context, browserName }) => {
  test.skip(browserName === "firefox", "Playwright can't emulate offline service-worker requests in Firefox");
  await openOn(page, "2026-12-10", "/");
  // Wait until the service worker has installed and cached the app shell.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.goto("/christmas");
  await expect(door(page, 10)).toHaveAttribute("data-state", "today");
});

test("with doors in every state, the calendar has no WCAG A/AA violations in any theme", async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript({ path: join(process.cwd(), "node_modules", "axe-core", "axe.min.js") });
  await openOn(page, "2026-12-08", "/");
  await finishToday(page);
  for (const theme of ["light", "dawn", "evening", "dark"]) {
    await page.addInitScript((value) => localStorage.setItem("gospel-labs:theme", value), theme);
    await openOn(page, "2026-12-10");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(door(page, 8)).toHaveAttribute("data-state", "played");
    const violations = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: { run: (c: Document, o: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe;
      const result = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    });
    expect(violations, theme).toEqual([]);
  }
});
