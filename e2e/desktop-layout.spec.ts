/**
 * 4.9's desktop frame: every page sits in one centred frame right of the sidebar, reading and game pages in a
 * narrower column with the same centre; the sidebar runs the page's full height and its contents stay in view;
 * and from 1280 px Home puts today's puzzle and today's Connect moment side by side.
 */
import { expect, test, type Page } from "@playwright/test";

test.skip(({ isMobile }) => isMobile, "large screens only");

const main = (page: Page) => page.getByRole("main");

async function centreOf(page: Page) {
  const h1 = (await main(page).locator("h1").first().boundingBox())!;
  const column = await main(page).locator("h1").first().evaluate((el) => {
    // The page's column: the nearest ancestor that is centred with auto margins.
    let node: HTMLElement | null = el.parentElement;
    while (node && getComputedStyle(node).marginLeft === "0px") node = node.parentElement;
    const box = (node ?? el).getBoundingClientRect();
    return { left: box.left, width: box.width };
  });
  return { h1, centre: column.left + column.width / 2 };
}

test("wide and narrow pages share one centre, and wide pages share their left edge", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const centres: number[] = [];
  const wideLefts: number[] = [];
  for (const [path, wide] of [
    ["/", true],
    ["/study", true],
    ["/notebook", true],
    ["/study/puzzles", false],
    ["/settings", false],
    ["/daily", false],
    ["/study/cases", false],
  ] as const) {
    await page.goto(path);
    await expect(main(page).locator("h1").first()).toBeVisible();
    const { h1, centre } = await centreOf(page);
    centres.push(centre);
    if (wide) wideLefts.push(h1.x);
  }
  for (const centre of centres) expect(Math.abs(centre - centres[0])).toBeLessThanOrEqual(1);
  for (const left of wideLefts) expect(Math.abs(left - wideLefts[0])).toBeLessThanOrEqual(1);
});

test("the sidebar runs the full height of a long page, and its privacy line stays on screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/investigate");
  await expect(main(page).locator("h1")).toBeVisible();
  const sidebar = page.locator("aside");
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(pageHeight).toBeGreaterThan(1500);
  expect((await sidebar.boundingBox())!.height).toBeGreaterThanOrEqual(pageHeight - 1);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const privacy = sidebar.getByText(/^No tracking\./);
  await expect(privacy).toBeInViewport();
  expect((await privacy.boundingBox())!.y).toBeGreaterThan(800);
  await expect(sidebar.getByRole("link", { name: "Home" })).toBeInViewport();
});

test("Home from 1280 px: today's puzzle and today's Connect moment side by side, tops aligned", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.setFixedTime(new Date("2026-11-30T12:00:00Z"));
  await page.goto("/");
  const puzzle = main(page).getByRole("link", { name: /^Today’s puzzle/ });
  const connect = main(page).locator("article").filter({ has: page.getByRole("heading", { name: "Connect with Christ" }) });
  await expect(puzzle).toBeVisible();
  await expect(connect.getByText(/^Today · /)).toBeVisible();
  const a = (await puzzle.boundingBox())!;
  const b = (await connect.boundingBox())!;
  // The puzzle is a clipping taped in a little crooked and Connect a taped print beside it (2026-12-07, the study
  // notebook), so they are no longer two equal cards: their tops line up within the clipping's tilt.
  expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(6);
  expect(b.x).toBeGreaterThan(a.x + a.width);
});
