/**
 * The daily puzzle (4.0): today's puzzle by the device's own date, Who am I?
 * (puzzle #1, Ruth: the type left the rotation on 2026-11-30, and Ruth stays
 * playable) and Missing word played the way a learner would, the result screen, the
 * Discovery Card, the share text, the streak (and hiding it), practice from
 * history, the Home card, midnight mid-game, running out of puzzles, offline,
 * and a backup round trip. The clock is set for each test, since which
 * puzzle is today's depends on the date.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import type { DailyResult } from "@/domain/daily/results";
import type { Puzzle, VerseWordlePuzzle, WhoAmIPuzzle } from "@/domain/daily/schema";
import type { DiscoveryCard } from "@/domain/study/user-data";
import { DAILY_CONTENT } from "@/lib/daily-content";
import { BACKUP_FROM_3_0 } from "@/persistence/legacy-fixtures";
import { expectNoScoring, expectStored, readStore } from "./study-helpers";
import { putStoredRecord } from "./study-raw-storage";

const puzzleOn = <T extends Puzzle>(date: string) => {
  const puzzle = DAILY_CONTENT.puzzles.find((item) => item.date === date);
  if (!puzzle) throw new Error(`No puzzle on ${date}`);
  return puzzle as unknown as T;
};

/** Noon UTC on a date (the tests run in UTC; see playwright.config.ts). */
const at = (date: string, time = "12:00:00") => new Date(`${date}T${time}Z`);

async function openOn(page: Page, date: string, path = "/daily", time?: string) {
  await page.clock.setFixedTime(at(date, time));
  await page.goto(path);
}

const main = (page: Page) => page.getByRole("main");
const options = (page: Page) => main(page).getByRole("region", { name: "Your answer" });

/** Plays a Who am I?: one wrong guess (when `wrongFirst`), then the right one. */
async function playWhoAmI(page: Page, puzzle: WhoAmIPuzzle, { wrongFirst = true } = {}) {
  const answer = puzzle.content.options.find((option) => option.id === puzzle.answer.optionId)!;
  const wrong = puzzle.content.options.find((option) => option.id !== puzzle.answer.optionId)!;
  if (wrongFirst) {
    await options(page).getByRole("button", { name: wrong.text, exact: true }).click();
    await expect(main(page).getByRole("listitem", { name: "Clue 2" })).toBeVisible();
    // The earlier clue folds to one line, so the answers stay near; it opens again with a tap.
    const first = main(page).getByRole("listitem", { name: "Clue 1" });
    await expect(first.getByRole("button", { expanded: false })).toBeVisible();
    await first.getByRole("button", { expanded: false }).click();
    await expect(first.getByRole("button", { name: "Hide" })).toBeVisible();
    await expect(options(page).getByRole("button", { name: new RegExp(`^${wrong.text}`) })).toBeDisabled();
  }
  await options(page).getByRole("button", { name: answer.text, exact: true }).click();
}

/** Types on the on-screen keyboard and presses Enter. */
async function typeGuess(page: Page, word: string) {
  const keyboard = main(page).getByRole("group", { name: "Keyboard" });
  for (const letter of word) await keyboard.getByRole("button", { name: new RegExp(`^${letter.toUpperCase()}(,|$)`) }).click();
  await keyboard.getByRole("button", { name: "Enter guess" }).click();
}

test("Who am I?: clues open one at a time, a wrong guess opens the next, and the answer ends on the verses", async ({ page }) => {
  const puzzle = puzzleOn<WhoAmIPuzzle>("2026-11-29");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: async (data: { text: string }) => ((window as unknown as { __shared: string }).__shared = data.text) });
  });
  await openOn(page, "2026-11-29");
  await expect(page.getByRole("heading", { level: 1, name: "Who am I?" })).toBeVisible();
  await expect(main(page)).toContainText("Today’s puzzle · #1");
  await expect(main(page).getByRole("listitem", { name: /^Clue/ })).toHaveCount(1);
  await expect(main(page).getByRole("img", { name: `1 of ${puzzle.content.clues.length} clues open` })).toBeVisible();

  await playWhoAmI(page, puzzle);
  await expect(main(page).getByRole("heading", { level: 2, name: "Ruth" })).toBeVisible();
  await expect(main(page)).toContainText("You found it");
  await expect(main(page).getByText("Solved with 2 clues", { exact: true })).toBeVisible();
  // The game's buttons are gone, so focus moves to the answer.
  await expect(main(page).locator("#result-heading")).toBeFocused();
  // The verse in the app, with the Church link, and one paragraph, labeled as Gospel Labs' suggestion.
  await expect(main(page).getByRole("link", { name: /Read on ChurchofJesusChrist\.org/ }).first()).toHaveAttribute("href", /churchofjesuschrist\.org\/study\/scriptures\/ot\/ruth\/1/);
  await expect(main(page)).toContainText(puzzle.explanation);
  await expect(main(page)).toContainText("Suggested by Gospel Labs");
  await expect(main(page)).toContainText(puzzle.reflection!);
  // Today's path: one primary Next, into the Connect moment the puzzle is paired with (not offered twice).
  const next = main(page).getByRole("link", { name: /^Next/ });
  await expect(next).toHaveAttribute("href", "/connect?session=jesus-wept&from=today");
  await expect(next).toHaveClass(/bg-accent/);
  await expect(main(page).locator("a.bg-accent")).toHaveCount(1);
  await expect(main(page).getByRole("heading", { name: "Keep going" })).toHaveCount(0);
  await expect(main(page).getByRole("link", { name: "More puzzles" })).toHaveAttribute("href", "/study/puzzles");
  // The win: the streak as a big number, with this week (Sunday to Saturday) as lights under day letters.
  await expect(main(page).locator("[data-daily-streak] p").first()).toHaveText("1-day streak");
  await expect(main(page).getByRole("img", { name: "Played 1 day this week" })).toBeVisible();
  await expectNoScoring(page);
  // The next step comes right under the answer, before the verses.
  const order = await main(page).locator("a, button, h2").evaluateAll((elements) => elements.map((element) => element.textContent?.trim() ?? ""));
  expect(order.findIndex((text) => text.startsWith("Next"))).toBeLessThan(order.findIndex((text) => text.startsWith("Read on ChurchofJesusChrist")));
  expect(order.indexOf("Share")).toBeLessThan(order.indexOf("Why it matters"));

  // The result is saved once, for the date.
  await expectStored<DailyResult>(page, "dailyResults", (records) => records.length === 1 && records[0].id === "2026-11-29" && records[0].cluesUsed === 2);

  // Share: spoiler-free, with the number, date, dots and link; never the streak.
  await main(page).getByRole("button", { name: "Share", exact: true }).click();
  const shared = await page.evaluate(() => (window as unknown as { __shared: string }).__shared);
  expect(shared).toBe(`Gospel Labs daily puzzle #1 · Nov 29\nWho am I?\n●●○\n\nhttp://localhost:${process.env.E2E_PORT ?? 3210}/daily?date=2026-11-29`);

  // Share as image: a 1080×1920 PNG made on the device; without file sharing it's saved as a download.
  const download = page.waitForEvent("download");
  await main(page).getByRole("button", { name: "Share as image" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("gospel-labs-1.png");
  const png = readFileSync((await file.path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);
  await expect(main(page).getByText("Image saved.")).toBeVisible();

  // Save as a Discovery Card.
  await main(page).getByRole("button", { name: "Save as a Discovery Card" }).click();
  await expect(main(page)).toContainText("Saved as a Discovery Card.");
  await expectStored<DiscoveryCard>(page, "discoveries", (cards) => cards.length === 1 && cards[0].origin.kind === "daily" && cards[0].title === "Ruth");

  // Coming back shows the same result, not a new game.
  await page.reload();
  await expect(main(page).getByRole("heading", { level: 2, name: "Ruth" })).toBeVisible();
  await expect(main(page).getByText("Solved with 2 clues", { exact: true })).toBeVisible();
});

test("Mystery word: marks every letter with a shape and words, gives its verse only as a hint, and works from a real keyboard", async ({ page }) => {
  const puzzle = puzzleOn<VerseWordlePuzzle>("2026-12-02");
  await openOn(page, "2026-12-02");
  await expect(page.getByRole("heading", { level: 1, name: "Mystery word" })).toBeVisible();
  // Nothing but the grid until the hint is asked for.
  const passage = main(page).getByRole("region", { name: "Hint" });
  await expect(passage).toHaveCount(0);
  await main(page).getByRole("button", { name: "Hint", exact: true }).click();
  await expect(passage.locator("[data-verse]")).toHaveCount(1);
  await expect(passage.getByRole("img", { name: "missing word, 5 letters" }).first()).toBeVisible(); // Isaiah 9:2 has the word twice
  // The word itself isn't on the page while it's played.
  await expect(passage).not.toContainText(/\blight\b/i);

  // A real keyboard: too short, then a wrong guess.
  await page.keyboard.type("hop");
  await page.keyboard.press("Enter");
  await expect(main(page)).toContainText("Five letters, please.");
  // Five letters that aren't a word aren't a guess.
  await page.keyboard.type("zz");
  await page.keyboard.press("Enter");
  await expect(main(page)).toContainText("Not in the word list.");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type("stair");
  await page.keyboard.press("Enter");
  // Screen readers hear the marks in a few words (the tiles show them on screen).
  await expect(main(page).getByText("S no, T elsewhere, A no, I elsewhere, R no.")).toHaveClass(/sr-only/);
  await expect(main(page).getByRole("list", { name: "Your guesses" }).getByRole("listitem")).toHaveCount(6);
  await expect(passage.locator("[data-verse]")).toHaveCount(2);
  await expect(passage.locator(`[data-verse="${puzzle.content.reveal[0]}"]`)).toBeVisible();
  // Each tile says what it means; nothing rests on colour.
  const guesses = main(page).getByRole("list", { name: "Your guesses" });
  await expect(guesses).toContainText("T, in the word, wrong spot");
  await expect(guesses).toContainText("A, not in the word");
  await expect(main(page).getByRole("group", { name: "Keyboard" }).getByRole("button", { name: "A, not in the word" })).toBeVisible();

  await typeGuess(page, puzzle.answer.word);
  await expect(main(page)).toContainText("You found it");
  await expect(main(page).getByRole("heading", { level: 2, name: "light" })).toBeVisible();
  await expect(main(page)).toContainText("The people that walked in darkness have seen a great light");
  await expectStored<DailyResult>(page, "dailyResults", (records) => records[0]?.guesses?.join(",") === "stair,light" && records[0].marks?.[1] === "ccccc");
  await expectNoScoring(page);
});

test("Mystery word: mouse and keyboard together, a real Enter after clicking a key submits the guess, not the key again", async ({ page }) => {
  const puzzle = puzzleOn<VerseWordlePuzzle>("2026-12-02");
  await openOn(page, "2026-12-02");
  const keyboard = main(page).getByRole("group", { name: "Keyboard" });
  const [first, ...rest] = [...puzzle.answer.word];
  const key = keyboard.getByRole("button", { name: new RegExp(`^${first.toUpperCase()}(,|$)`) });
  // The first letter from the screen (the key doesn't keep focus), the rest typed.
  await key.click();
  await expect(key).not.toBeFocused();
  await page.keyboard.type(rest.join(""));
  await page.keyboard.press("Enter");
  await expect(main(page)).toContainText("You found it");
  await expectStored<DailyResult>(page, "dailyResults", (records) => records[0]?.guesses?.join(",") === puzzle.answer.word);
});

test("the puzzle's date is fixed when it opens, so midnight never swaps it mid-game", async ({ page }) => {
  const puzzle = puzzleOn<WhoAmIPuzzle>("2026-11-29");
  await openOn(page, "2026-11-29", "/daily", "23:59:00");
  await expect(main(page)).toContainText("Sunday, November 29");
  await page.clock.setFixedTime(at("2026-11-30", "00:01:00"));
  await playWhoAmI(page, puzzle, { wrongFirst: false });
  await expect(main(page).getByRole("heading", { level: 2, name: "Ruth" })).toBeVisible();
  await expectStored<DailyResult>(page, "dailyResults", (records) => records.length === 1 && records[0].date === "2026-11-29");
  // The next day's puzzle is there on the next visit.
  await page.goto("/daily");
  await expect(main(page)).toContainText("Monday, November 30");
});

test("past puzzles can be played as practice from history; practice never changes the streak", async ({ page }) => {
  await openOn(page, "2026-11-29");
  await playWhoAmI(page, puzzleOn("2026-11-29"));
  await expect(main(page).getByRole("heading", { level: 2, name: "Ruth" })).toBeVisible();

  await openOn(page, "2026-12-01", "/daily/history");
  await expect(page.getByRole("heading", { level: 1, name: "Past puzzles" })).toBeVisible();
  const rows = main(page).getByRole("list").last().getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Today");
  // A played day shows its answer and dots; an unplayed one hides the answer.
  await expect(rows.filter({ hasText: "Ruth" })).toHaveCount(1);
  await expect(rows.filter({ hasText: "Nov 30" })).toContainText("Play for practice");
  await expect(main(page).getByRole("heading", { name: "Your bests" })).toBeVisible();
  await expect(main(page).locator("[data-daily-streak]").first()).toHaveText("1-day streak");

  await rows.filter({ hasText: "Nov 30" }).getByRole("link").click();
  await expect(page).toHaveURL(/\/daily\?date=2026-11-30/);
  await expect(main(page)).toContainText("Practice doesn’t change your streak.");
  await main(page).getByRole("button", { name: "Show me the answer" }).click();
  await expect(main(page).getByRole("heading", { level: 2, name: "loved" })).toBeVisible();
  await expect(main(page).getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
  expect((await readStore<DailyResult>(page, "dailyResults")).map((record) => record.date)).toEqual(["2026-11-29"]);

  // A future puzzle can't be opened early: the link falls back to today's.
  await page.goto("/daily?date=2026-12-20");
  await expect(main(page)).toContainText("Tuesday, December 1");
});

test("Home: today's puzzle is the top card, then done with the streak; the streak can be hidden", async ({ page }) => {
  await openOn(page, "2026-11-29", "/");
  const card = main(page).getByRole("link", { name: /^Today’s puzzle · #1/ });
  await expect(card).toContainText("Who am I?");
  await expect(card).toContainText("About 3 min");
  // 4.5: the card is big, and its Play button is on a phone's first screen (e2e/home-puzzles.spec.ts has the rest).
  await expect(card.getByText("Play", { exact: true })).toBeInViewport();
  await card.click();
  await expect(page).toHaveURL(/\/daily$/);
  await playWhoAmI(page, puzzleOn("2026-11-29"), { wrongFirst: false });
  await expect(main(page).getByRole("heading", { level: 2, name: "Ruth" })).toBeVisible();

  await page.goto("/");
  const done = main(page).getByRole("region", { name: "Today’s puzzle" });
  await expect(done).toContainText("Today’s puzzle is done");
  await expect(done).toContainText("1-day streak");
  await expect(done.getByRole("link", { name: "Past puzzles" })).toHaveAttribute("href", "/daily/history");
  await expectNoScoring(page);

  await page.goto("/settings/study");
  await page.getByRole("switch", { name: "Hide my streak" }).check();
  await page.goto("/");
  await expect(main(page).getByRole("region", { name: "Today’s puzzle" })).not.toContainText("streak");
  await page.goto("/daily");
  await expect(main(page).locator("[data-daily-streak]")).toHaveCount(0);
});

test("when there's no puzzle for today, the practice archive shows instead of a blank page", async ({ page }) => {
  await openOn(page, "2027-03-01");
  await expect(page.getByRole("heading", { level: 1, name: "No new puzzle today" })).toBeVisible();
  await expect(main(page).getByRole("listitem")).toHaveCount(DAILY_CONTENT.puzzles.length);
});

test("the puzzle page works offline", async ({ page, context }) => {
  await openOn(page, "2026-11-29", "/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.goto("/daily");
  await expect(page.getByRole("heading", { level: 1, name: "Who am I?" })).toBeVisible();
  await page.goto("/daily/history");
  await expect(page.getByRole("heading", { level: 1, name: "Past puzzles" })).toBeVisible();
});

test("daily results survive export, delete everything, and import", async ({ page }, testInfo) => {
  await openOn(page, "2026-11-29");
  await playWhoAmI(page, puzzleOn("2026-11-29"));
  await expect(main(page).getByRole("heading", { level: 2, name: "Ruth" })).toBeVisible();
  const before = await readStore<DailyResult>(page, "dailyResults");

  await page.goto("/settings/data");
  const path = testInfo.outputPath("daily-backup.json");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export backup" }).click()]);
  await download.saveAs(path);
  expect(JSON.parse(readFileSync(path, "utf8"))).toMatchObject({ version: 5, study: { daily: before } });

  await page.getByRole("button", { name: "Delete all data" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete all data?" });
  await confirm.getByRole("checkbox", { name: /I understand/ }).check();
  await confirm.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("list", { name: "Saved on this device" })).toContainText("0 daily puzzle results");

  await page.locator('input[type="file"]').setInputFiles(path);
  const dialog = page.getByRole("dialog", { name: "Import backup" });
  await expect(dialog).toContainText("Daily puzzles: 1 new");
  await dialog.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("list", { name: "Saved on this device" })).toContainText("1 daily puzzle result");
  expect(await readStore<DailyResult>(page, "dailyResults")).toEqual(before);
});

test("on today's puzzle, Show me the answer asks once more before ending it", async ({ page }) => {
  await openOn(page, "2026-11-29");
  await main(page).getByRole("button", { name: "Show me the answer" }).click();
  const ask = main(page).getByRole("group", { name: "Show the answer?" });
  await expect(ask).toContainText("This ends today’s puzzle.");
  await ask.getByRole("button", { name: "Keep trying" }).click();
  await expect(main(page).getByRole("region", { name: "Your answer" })).toBeVisible();
  expect(await readStore<DailyResult>(page, "dailyResults")).toEqual([]);

  await main(page).getByRole("button", { name: "Show me the answer" }).click();
  await main(page).getByRole("group", { name: "Show the answer?" }).getByRole("button", { name: "Show the answer" }).click();
  await expect(main(page)).toContainText("Answer shown");
  await expectStored<DailyResult>(page, "dailyResults", (records) => records[0]?.outcome === "revealed");
});

test("an app left open moves on to the new day when shown again, but never under a game in progress", async ({ page }) => {
  const showAgain = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // Home, resumed the next morning: the new day's puzzle.
  await openOn(page, "2026-11-29", "/");
  await expect(main(page).getByRole("link", { name: /^Today’s puzzle · #1/ })).toBeVisible();
  await page.clock.setFixedTime(at("2026-11-30", "07:00:00"));
  await showAgain();
  await expect(main(page).getByRole("link", { name: /^Today’s puzzle · #2/ })).toBeVisible();

  // /daily opened yesterday and not played: the new day's puzzle.
  await openOn(page, "2026-11-29");
  await expect(main(page)).toContainText("Sunday, November 29");
  await page.clock.setFixedTime(at("2026-11-30", "07:00:00"));
  await showAgain();
  await expect(main(page)).toContainText("Monday, November 30");

  // A game in progress keeps its date until it's done, and is saved for that date.
  const puzzle = puzzleOn<WhoAmIPuzzle>("2026-11-29");
  await openOn(page, "2026-11-29", "/daily", "23:00:00");
  const wrong = puzzle.content.options.find((option) => option.id !== puzzle.answer.optionId)!;
  await options(page).getByRole("button", { name: wrong.text, exact: true }).click();
  await page.clock.setFixedTime(at("2026-11-30", "07:00:00"));
  await showAgain();
  await expect(main(page)).toContainText("Sunday, November 29");
  await playWhoAmI(page, puzzle, { wrongFirst: false });
  await expectStored<DailyResult>(page, "dailyResults", (records) => records.length === 1 && records[0].date === "2026-11-29");
});

test("replacing with a backup that has no puzzle history says the past puzzles will be cleared", async ({ page }, testInfo) => {
  await openOn(page, "2026-11-29");
  await playWhoAmI(page, puzzleOn("2026-11-29"));
  await expect(main(page).getByRole("heading", { level: 2, name: "Ruth" })).toBeVisible();
  await page.goto("/settings/data");
  const path = testInfo.outputPath("from-3.0.json");
  writeFileSync(path, BACKUP_FROM_3_0);
  await page.locator('input[type="file"]').setInputFiles(path);
  const dialog = page.getByRole("dialog", { name: "Import backup" });
  await dialog.getByText("Replace all my data").click();
  await expect(dialog).toContainText("This backup has no daily puzzle history, so your past puzzle results will be cleared.");
});

test("a half-played puzzle carries on after a reload, Home says Continue, and finishing clears the draft", async ({ page }) => {
  const puzzle = puzzleOn<VerseWordlePuzzle>("2026-12-02");
  await openOn(page, "2026-12-02");
  await typeGuess(page, "stair");
  await expectStored<{ id: string }>(page, "puzzleDrafts", (records) => records.length === 1 && records[0].id === "daily:2026-12-02");

  // A reload (or a killed tab) carries on: the guess and its marks.
  await page.reload();
  await expect(main(page).getByRole("list", { name: "Your guesses" })).toContainText("T, in the word, wrong spot");

  // Home says how far it got.
  await page.goto("/");
  const card = main(page).getByRole("link", { name: /^Today’s puzzle · #4/ });
  await expect(card.getByText("Continue · 1 guess", { exact: true })).toBeVisible();
  await card.click();
  await expect(main(page).getByRole("list", { name: "Your guesses" })).toContainText("T, in the word, wrong spot");
  await typeGuess(page, puzzle.answer.word);
  await expect(main(page).getByRole("heading", { level: 2, name: "light" })).toBeVisible();
  // The result keeps both guesses, and the draft is gone with it.
  await expectStored<DailyResult>(page, "dailyResults", (records) => records[0]?.guesses?.join(",") === "stair,light");
  expect(await readStore(page, "puzzleDrafts")).toEqual([]);
  await page.goto("/");
  await expect(main(page).getByRole("region", { name: "Today’s puzzle" })).toContainText("Today’s puzzle is done");
});

test("Who am I? carries on with its clues open and wrong guesses ruled out; practice resumes without a result", async ({ page }) => {
  const puzzle = puzzleOn<WhoAmIPuzzle>("2026-11-29");
  const wrong = puzzle.content.options.find((option) => option.id !== puzzle.answer.optionId)!;
  await openOn(page, "2026-11-29");
  await options(page).getByRole("button", { name: wrong.text, exact: true }).click();
  await expect(main(page).getByRole("listitem", { name: "Clue 2" })).toBeVisible();
  await expectStored(page, "puzzleDrafts", (records) => records.length === 1);
  await page.reload();
  await expect(main(page).getByRole("listitem", { name: "Clue 2" })).toBeVisible();
  await expect(options(page).getByRole("button", { name: new RegExp(`^${wrong.text}`) })).toBeDisabled();
  await page.goto("/");
  await expect(main(page).getByRole("link", { name: /^Today’s puzzle · #1/ }).getByText("Continue · clue 2", { exact: true })).toBeVisible();

  // The next day it's practice: it still carries on, and finishing it never writes a result.
  await openOn(page, "2026-11-30", "/daily?date=2026-11-29");
  await expect(main(page)).toContainText("Practice doesn’t change your streak.");
  await expect(main(page).getByRole("listitem", { name: "Clue 2" })).toBeVisible();
  await playWhoAmI(page, puzzle, { wrongFirst: false });
  await expect(main(page).getByRole("heading", { level: 2, name: "Ruth" })).toBeVisible();
  expect(await readStore(page, "dailyResults")).toEqual([]);
  expect(await readStore(page, "puzzleDrafts")).toEqual([]);
  // Play again starts a fresh round, never the old draft.
  await main(page).getByRole("button", { name: "Play it again" }).click();
  await expect(main(page).getByRole("listitem", { name: /^Clue/ })).toHaveCount(1);
});

test("a shared link opens the sharer's puzzle, and one dated after the reader's today never shows it", async ({ page }) => {
  // The sharer's date, today for the reader too: today's puzzle, as today's.
  await openOn(page, "2026-11-30", "/daily?date=2026-11-30");
  await expect(main(page)).toContainText("Today’s puzzle · #2");
  // A day behind the sharer (a time zone ahead): the reader's own today, never tomorrow's puzzle.
  await openOn(page, "2026-11-30", "/daily?date=2026-12-01");
  await expect(main(page).getByText("This puzzle opens tomorrow. Here’s today’s.")).toBeVisible();
  await expect(main(page)).toContainText("Today’s puzzle · #2");
  await expect(main(page)).toContainText("Monday, November 30");
  await expect(main(page)).not.toContainText("Tuesday, December 1");
  // A day ahead of the sharer: their puzzle, as practice.
  await openOn(page, "2026-12-01", "/daily?date=2026-11-30");
  await expect(main(page)).toContainText("Practice · #2");
});

test("after the last written puzzle, days with no puzzle never end the streak", async ({ page }) => {
  // Open the app's database first (the puzzle page reads it), then store three played days, Feb 26–28.
  await openOn(page, "2027-02-28");
  await expect(main(page).getByRole("button", { name: "Show me the answer" })).toBeVisible();
  for (const date of ["2027-02-26", "2027-02-27", "2027-02-28"]) {
    const puzzle = puzzleOn(date);
    await putStoredRecord(page, "dailyResults", {
      id: date,
      dataVersion: 1,
      date,
      puzzleId: puzzle.id,
      type: puzzle.type,
      startedAt: `${date}T12:00:00.000Z`,
      completedAt: `${date}T12:05:00.000Z`,
      updatedAt: `${date}T12:05:00.000Z`,
      outcome: "revealed",
    });
  }
  await openOn(page, "2027-03-03", "/daily/history");
  await expect(main(page).locator("[data-daily-streak]").first()).toHaveText("3-day streak");
  await expect(main(page)).not.toContainText("You missed a day");
  await openOn(page, "2027-03-03", "/daily");
  await expect(page.getByRole("heading", { level: 1, name: "No new puzzle today" })).toBeVisible();
});

test("today is one path: the puzzle, then Next into a Connect moment, whose Done ends the day back Home", async ({ page }) => {
  const puzzle = puzzleOn<VerseWordlePuzzle>("2026-12-02");
  const paired = puzzle.related?.kind === "connect" ? puzzle.related.id : undefined;
  await openOn(page, "2026-12-02");
  await main(page).getByRole("button", { name: "Show me the answer" }).click();
  await main(page).getByRole("group", { name: "Show the answer?" }).getByRole("button", { name: "Show the answer" }).click();

  const next = main(page).getByRole("link", { name: /^Next/ });
  await expect(next).toHaveAttribute("href", paired ? `/connect?session=${paired}&from=today` : "/connect?from=today");
  await expect(main(page).locator("a.bg-accent")).toHaveCount(1);
  await next.click();
  await expect(page).toHaveURL(/\/connect\?.*from=today/);
  await expect(main(page).getByRole("button", { name: "Continue", exact: true })).toBeVisible();
  // The path ends here: one Done back Home, no Previous or Next, and no counters.
  await expect(main(page).getByRole("navigation", { name: "Moments" })).toHaveCount(0);
  await expect(main(page).getByRole("link", { name: "Close and return Home" })).toHaveCount(0);
  await expectNoScoring(page);
  await main(page).getByRole("button", { name: "Continue", exact: true }).click();
  await main(page).getByRole("link", { name: "Done for today, back Home" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(main(page).getByRole("region", { name: "Today’s puzzle" })).toContainText("Today’s puzzle is done");

  // The Connect tab itself is unchanged: Close, and Previous and Next.
  await page.goto("/connect");
  await expect(main(page).getByRole("navigation", { name: "Moments" })).toBeVisible();
  await main(page).getByRole("button", { name: "Continue", exact: true }).click();
  await expect(main(page).getByRole("link", { name: "Close and return Home" })).toBeVisible();
  await expect(main(page).getByRole("link", { name: "Done for today, back Home" })).toHaveCount(0);
});

test("Mystery word: the answer says how it points to Jesus", async ({ page }, info) => {
  const puzzle = puzzleOn<VerseWordlePuzzle>("2026-12-08");
  await openOn(page, "2026-12-08");
  await typeGuess(page, "house");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/word-${info.project.name}.png` });
  await typeGuess(page, puzzle.answer.word);
  await expect(main(page).getByRole("heading", { name: "How it points to Jesus" })).toBeVisible();
  await expect(main(page)).toContainText(puzzle.content.connection!);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/word-out-${info.project.name}.png`, fullPage: true });
});
