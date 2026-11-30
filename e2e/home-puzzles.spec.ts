/**
 * 4.5's Home: puzzles first, with one primary button. Today's puzzle is the big card at the top (Play); once it's
 * done the card says so and "More puzzles" lists pack puzzles not yet solved; then Connect, the
 * current study (a secondary row), Recommended, discoveries (only once there are any), and What's new. From
 * December 1 to January 6 (the learner's own date) the puzzle card wears a small star, and nothing else.
 */
import { expect, test, type Page } from "@playwright/test";
import { keepPlaying } from "@/components/study/dashboard/keep-playing";
import { packExplorationId } from "@/domain/daily/packs";
import type { VerseDetectivePuzzle } from "@/domain/daily/schema";
import { PUZZLE_PACKS } from "@/lib/puzzle-packs";

const main = (page: Page) => page.getByRole("main");
const star = (page: Page) => main(page).locator("[data-season-star]");
/** The packs a production build shows. */
const PACKS = PUZZLE_PACKS.filter((pack) => pack.status === "ready");

async function openHome(page: Page, date: string, time = "12:00:00") {
  await page.clock.setFixedTime(new Date(`${date}T${time}Z`));
  await page.goto("/");
}

/** Home's primary buttons (solid accent), in the page itself. */
const primaries = (page: Page) => main(page).locator(".bg-accent");

/** Ends today's puzzle with Show me the answer (it counts as played). */
async function finishToday(page: Page) {
  await page.goto("/daily");
  await main(page).getByRole("button", { name: "Show me the answer" }).click();
  await main(page).getByRole("group", { name: "Show the answer?" }).getByRole("button", { name: "Show the answer" }).click();
  await expect(main(page)).toContainText("Answer shown");
  await page.goto("/");
}

test("Home leads with today's puzzle, then Connect, the current study, Recommended, discoveries, and What's new", async ({ page }) => {
  await openHome(page, "2026-12-01");
  const play = main(page).getByRole("link", { name: /^Today’s puzzle · #3/ });
  await expect(play).toContainText("Play");
  // Play is on a phone's first screen.
  await expect(play.getByText("Play", { exact: true })).toBeInViewport();
  // Nothing to keep playing until today's puzzle is done.
  await expect(main(page).getByRole("region", { name: "More puzzles" })).toHaveCount(0);
  // One primary button on Home: Play.
  await expect(primaries(page)).toHaveCount(1);
  await expect(primaries(page)).toHaveText(/Play/);
  // No empty discoveries box on a first visit.
  await expect(main(page).getByRole("region", { name: "Your discoveries" })).toHaveCount(0);

  const order = [
    play,
    main(page).getByRole("heading", { level: 2, name: "Connect with Christ" }),
    main(page).getByRole("region", { name: "Your study" }),
    main(page).getByRole("region", { name: "Recommended" }),
    main(page).getByRole("region", { name: "What’s new" }),
  ];
  const tops: number[] = [];
  for (const item of order) {
    await expect(item).toBeVisible();
    tops.push((await item.boundingBox())!.y);
  }
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  // The study is a quiet secondary row under the puzzle's Play.
  await expect(main(page).getByRole("region", { name: "Your study" }).getByRole("link", { name: /Start this study$/ })).toBeVisible();
  await expect(main(page).getByRole("link", { name: /^Only a few minutes\?/ })).toHaveCount(0);
});

test("once today's puzzle is done, More puzzles lists unsolved pack puzzles, a started pack first", async ({ page }) => {
  await openHome(page, "2026-12-01");
  await finishToday(page);
  const row = main(page).getByRole("region", { name: "More puzzles" });
  const links = row.getByRole("list").getByRole("link");
  const expected = keepPlaying(PACKS, []);
  // No "Keep playing" button: it only repeated the first row.
  await expect(main(page).getByRole("link", { name: /^Keep playing/ })).toHaveCount(0);
  await expect(primaries(page)).toHaveCount(0);
  await expect(main(page).getByRole("region", { name: "Today’s puzzle" })).toContainText("Today’s puzzle is done");
  expect(expected).toHaveLength(3);
  await expect(links).toHaveCount(3);
  for (const [index, { pack, puzzle }] of expected.entries()) {
    await expect(links.nth(index)).toHaveAttribute("href", `/study/puzzles?pack=${pack.id}&puzzle=${puzzle.id}`);
    await expect(links.nth(index)).toContainText(pack.title);
  }
  // The row sits under the done card: before Connect on phones and tablets, beside it from 1280 px (4.9), and
  // above the current study either way.
  const rowBox = (await row.boundingBox())!;
  const connectBox = (await main(page).getByRole("heading", { level: 2, name: "Connect with Christ" }).boundingBox())!;
  const studyBox = (await main(page).getByRole("region", { name: "Your study" }).boundingBox())!;
  expect(rowBox.y).toBeLessThan(studyBox.y);
  if (page.viewportSize()!.width < 1280) expect(rowBox.y).toBeLessThan(connectBox.y);
  else expect(connectBox.x).toBeGreaterThan(rowBox.x + rowBox.width);
  await expect(row.getByRole("link", { name: /^All puzzles/ })).toHaveAttribute("href", "/study/puzzles");

  // Solve one pack puzzle: it leaves the row, and its pack comes first.
  const miracles = PACKS.find((pack) => pack.id === "miracles-of-jesus")!;
  const lazarus = miracles.puzzles.find((puzzle) => puzzle.id === "lazarus-come-forth") as VerseDetectivePuzzle;
  const found = lazarus.content.phrases.find((phrase) => phrase.id === lazarus.answer.phraseId)!;
  await page.goto("/study/puzzles?pack=miracles-of-jesus&puzzle=lazarus-come-forth");
  await main(page).getByRole("button", { name: new RegExp(`^${found.phrase}`) }).click();
  await expect(main(page).getByRole("heading", { level: 2, name: `“${found.phrase}”` })).toBeVisible();
  await page.goto("/");
  const next = keepPlaying(PACKS, [{ id: packExplorationId(miracles.id), completedActivities: ["lazarus-come-forth"] }]);
  await expect(links).toHaveCount(next.length);
  await expect(links.first()).toHaveAttribute("href", `/study/puzzles?pack=${next[0].pack.id}&puzzle=${next[0].puzzle.id}`);
  await expect(row.locator('a[href$="puzzle=lazarus-come-forth"]')).toHaveCount(0);

  // A row opens the puzzle on its pack's page.
  await links.first().click();
  await expect(page).toHaveURL(`/study/puzzles?pack=${next[0].pack.id}&puzzle=${next[0].puzzle.id}`);
  await expect(main(page)).toContainText(` · ${next[0].pack.title}`);
});

test("the Christmas star shows from December 1 to January 6 only, and never moves", async ({ page }) => {
  await openHome(page, "2026-11-30", "23:30:00");
  await expect(main(page).getByRole("link", { name: /^Today’s puzzle/ })).toBeVisible();
  await expect(star(page)).toHaveCount(0);

  await openHome(page, "2026-12-01", "00:30:00");
  await expect(star(page)).toHaveCount(1);
  await expect(star(page)).toBeVisible();
  await expect(star(page)).toHaveAttribute("aria-hidden", "true");
  // Nothing animates, so reduced motion changes nothing.
  expect(await star(page).evaluate((element) => element.getAnimations().length)).toBe(0);

  await finishToday(page);
  await expect(main(page).getByRole("region", { name: "Today’s puzzle" }).locator("[data-season-star]")).toBeVisible();

  await openHome(page, "2027-01-06", "23:30:00");
  await expect(star(page)).toHaveCount(1);
  await openHome(page, "2027-01-07", "00:30:00");
  await expect(main(page).getByRole("link", { name: /^(Today’s puzzle|Play a past puzzle)/ })).toBeVisible();
  await expect(star(page)).toHaveCount(0);
});

test("the season follows the device's own time zone", async ({ browser }) => {
  // 03:00 UTC on December 1 is still November 30 in Denver.
  const context = await browser.newContext({ timezoneId: "America/Denver" });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-12-01T03:00:00Z"));
  await page.goto("/");
  await expect(main(page).getByRole("link", { name: /^Today’s puzzle/ })).toBeVisible();
  await expect(star(page)).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-12-01T08:00:00Z"));
  await page.reload();
  await expect(main(page).getByRole("link", { name: /^Today’s puzzle/ })).toBeVisible();
  await expect(star(page)).toHaveCount(1);
  await context.close();
});
