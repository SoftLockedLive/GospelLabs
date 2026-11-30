/**
 * Verse detective and Groups of three (4.5), played the way a learner would: as today's puzzle (the result, the
 * stored result and the share text) and in a puzzle pack (marked solved, never stored as a daily result), by
 * mouse and by keyboard, with every mark in words for screen readers.
 *
 * The tests use whichever puzzles of these types the content has: the first daily one of each type (played on its
 * own date), and the first pack puzzle. Until the content adds them (4.5's content work) a test is skipped,
 * saying why. The schema, checkers, share text and fixtures are covered by src/domain/daily/puzzle-types.test.ts.
 */
import { expect, test, type Page } from "@playwright/test";
import type { DailyResult } from "@/domain/daily/results";
import type { ConnectionsPuzzle, DailyPuzzle, Puzzle, VerseDetectivePuzzle } from "@/domain/daily/schema";
import { DAILY_CONTENT } from "@/lib/daily-content";
import { PUZZLE_PACKS } from "@/lib/puzzle-packs";
import { expectNoScoring, expectStored, readStore } from "./study-helpers";

type Dated<T> = T & { date: string };

const dailyOf = <T extends Puzzle>(type: T["type"]) => DAILY_CONTENT.puzzles.find((puzzle: DailyPuzzle) => puzzle.type === type) as Dated<T> | undefined;
const packOf = <T extends Puzzle>(type: T["type"]) =>
  PUZZLE_PACKS.filter((pack) => pack.status === "ready")
    .flatMap((pack) => pack.puzzles)
    .find((puzzle) => puzzle.type === type) as T | undefined;

const main = (page: Page) => page.getByRole("main");

async function openToday(page: Page, date: string) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: async (data: { text: string }) => ((window as unknown as { __shared: string }).__shared = data.text) });
  });
  await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
  await page.goto("/daily");
}

const shared = (page: Page) => page.evaluate(() => (window as unknown as { __shared?: string }).__shared);

// --- Verse detective -----------------------------------------------------------------

const answerOf = (puzzle: VerseDetectivePuzzle) => puzzle.content.phrases.find((phrase) => phrase.id === puzzle.answer.phraseId)!;
const decoyOf = (puzzle: VerseDetectivePuzzle) => puzzle.content.phrases.find((phrase) => phrase.id !== puzzle.answer.phraseId)!;
const phrase = (page: Page, text: string) => main(page).getByRole("button", { name: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });

test("Verse detective: a wrong tap is ruled out in words, the right phrase is found by keyboard, and the result shares only dots", async ({ page }) => {
  const puzzle = dailyOf<VerseDetectivePuzzle>("verse-detective");
  test.skip(!puzzle, "No daily Verse detective puzzle in the content yet");
  const { phrases } = puzzle!.content;
  await openToday(page, puzzle!.date);
  await expect(page.getByRole("heading", { level: 1, name: "Verse detective" })).toBeVisible();
  await expect(main(page).getByRole("region", { name: "In other words" })).toContainText(puzzle!.content.paraphrase);
  await expect(main(page).getByRole("img", { name: `0 of ${phrases.length} phrases tapped` })).toBeVisible();

  const decoy = decoyOf(puzzle!);
  await phrase(page, decoy.phrase).click();
  await expect(main(page).getByText(/^Not this one\./)).toBeVisible();
  await expect(phrase(page, decoy.phrase)).toHaveAccessibleName(`${decoy.phrase} (not this one)`);
  await expect(phrase(page, decoy.phrase)).toHaveAttribute("aria-disabled", "true");
  await expect(main(page).getByRole("img", { name: `1 of ${phrases.length} phrases tapped` })).toBeVisible();

  // The answer, from the keyboard.
  const answer = answerOf(puzzle!);
  await phrase(page, answer.phrase).focus();
  await page.keyboard.press("Enter");
  await expect(main(page)).toContainText("You found it");
  await expect(main(page).getByRole("heading", { level: 2, name: `“${answer.phrase}”` })).toBeFocused();
  await expect(main(page).getByText("Found it in 2 taps", { exact: true })).toBeVisible();
  await expect(main(page).locator("mark").first()).toBeVisible();
  await expectNoScoring(page);
  await expectStored<DailyResult>(page, "dailyResults", (records) => records.length === 1 && records[0].type === "verse-detective" && records[0].tapsUsed === 2 && records[0].phraseCount === phrases.length);

  await main(page).getByRole("button", { name: "Share", exact: true }).click();
  await expect.poll(() => shared(page)).toMatch(new RegExp(`\\nVerse detective\\n●●${"○".repeat(phrases.length - 2)}\\n`));
  expect(await shared(page)).not.toContain(answer.phrase);
});

test("Verse detective in a pack: solved, marked solved, and never a daily result", async ({ page }) => {
  const puzzle = packOf<VerseDetectivePuzzle>("verse-detective");
  test.skip(!puzzle, "No Verse detective puzzle in a ready pack yet");
  await page.goto(`/study/puzzles?puzzle=${puzzle!.id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Verse detective" })).toBeVisible();
  await phrase(page, answerOf(puzzle!).phrase).click();
  await expect(main(page).getByText("Found it in 1 tap", { exact: true })).toBeVisible();
  await expect(main(page).getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
  await expectStored<{ completedActivities: string[] }>(page, "explorations", (records) => records.some((record) => record.completedActivities.includes(puzzle!.id)));
  expect(await readStore(page, "dailyResults")).toEqual([]);
});

test("a half-played pack puzzle carries on after a reload, and finishing it is never a daily result", async ({ page }) => {
  const puzzle = packOf<VerseDetectivePuzzle>("verse-detective");
  test.skip(!puzzle, "No Verse detective puzzle in a ready pack yet");
  await page.goto(`/study/puzzles?puzzle=${puzzle!.id}`);
  await phrase(page, decoyOf(puzzle!).phrase).click();
  await expect(main(page).getByRole("img", { name: `1 of ${puzzle!.content.phrases.length} phrases tapped` })).toBeVisible();
  await expectStored<{ id: string; kind: string }>(page, "puzzleDrafts", (records) => records.length === 1 && records[0].kind === "pack");
  await page.reload();
  await expect(main(page).getByRole("img", { name: `1 of ${puzzle!.content.phrases.length} phrases tapped` })).toBeVisible();
  await phrase(page, answerOf(puzzle!).phrase).click();
  await expect(main(page).getByText("Found it in 2 taps", { exact: true })).toBeVisible();
  expect(await readStore(page, "dailyResults")).toEqual([]);
  expect(await readStore(page, "puzzleDrafts")).toEqual([]);
});

// --- Groups of three -----------------------------------------------------------------------

const textOf = (puzzle: ConnectionsPuzzle, id: string) => puzzle.content.tiles.find((tile) => tile.id === id)!.text;
const tiles = (page: Page) => main(page).getByRole("list", { name: "Tiles" });

async function pick(page: Page, puzzle: ConnectionsPuzzle, ids: readonly string[]) {
  for (const id of ids) await tiles(page).getByRole("button", { name: textOf(puzzle, id), exact: true }).click();
  await main(page).getByRole("button", { name: "Check", exact: true }).click();
}

test("Groups of three: picks are pressed buttons, a near miss says so, groups open with their verses, and the last group is found by elimination", async ({ page }) => {
  const puzzle = dailyOf<ConnectionsPuzzle>("connections");
  test.skip(!puzzle, "No daily Groups of three puzzle in the content yet");
  const [first, second, third] = puzzle!.answer.groups;
  await openToday(page, puzzle!.date);
  await expect(page.getByRole("heading", { level: 1, name: "Groups of three" })).toBeVisible();
  await expect(tiles(page).getByRole("button")).toHaveCount(9);
  await expect(main(page).getByRole("img", { name: "No mistakes yet, 3 allowed" })).toBeVisible();

  // Picking is shown with aria-pressed (and a check), and a tile can be unpicked.
  const tile = tiles(page).getByRole("button", { name: textOf(puzzle!, first.tileIds[0]), exact: true });
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "false");
  await expect(main(page).getByRole("button", { name: "Check", exact: true })).toBeDisabled();

  // Two of one group and one of another: a near miss.
  await pick(page, puzzle!, [first.tileIds[0], first.tileIds[1], second.tileIds[0]]);
  await expect(main(page)).toContainText("Not a group, but two of them go together. 2 mistakes left.");
  await expect(main(page).getByRole("img", { name: "1 mistake made, 3 allowed" })).toBeVisible();

  await pick(page, puzzle!, first.tileIds);
  await expect(main(page)).toContainText(`Found: ${first.label}.`);
  await expect(main(page).getByRole("region", { name: "Groups found" })).toContainText(first.label);
  await expect(tiles(page).getByRole("button")).toHaveCount(6);

  await pick(page, puzzle!, second.tileIds);
  await expect(main(page)).toContainText("You found all three");
  await expect(main(page).getByText("1 mistake", { exact: true })).toBeVisible();
  for (const group of [first, second, third]) await expect(main(page).getByRole("region", { name: "The groups and their verses" })).toContainText(group.label);
  await expectNoScoring(page);
  await expectStored<DailyResult>(page, "dailyResults", (records) => records.length === 1 && records[0].type === "connections" && records[0].tries === "mgg" && records[0].mistakes === 1);

  await main(page).getByRole("button", { name: "Share", exact: true }).click();
  await expect.poll(() => shared(page)).toMatch(/\nGroups of three\n✕■■\n/);
  for (const group of [first, second, third]) expect(await shared(page)).not.toContain(group.label);
});

test("Groups of three in a pack: the third mistake shows the groups, from the keyboard, and isn't marked solved", async ({ page }) => {
  const puzzle = packOf<ConnectionsPuzzle>("connections");
  test.skip(!puzzle, "No Groups of three puzzle in a ready pack yet");
  const [first, second, third] = puzzle!.answer.groups;
  await page.goto(`/study/puzzles?puzzle=${puzzle!.id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Groups of three" })).toBeVisible();
  const misses = [
    [first.tileIds[0], second.tileIds[0], third.tileIds[0]],
    [first.tileIds[1], second.tileIds[1], third.tileIds[1]],
    [first.tileIds[2], second.tileIds[2], third.tileIds[2]],
  ];
  for (const ids of misses) {
    for (const id of ids) {
      await tiles(page).getByRole("button", { name: textOf(puzzle!, id), exact: true }).focus();
      await page.keyboard.press("Space");
    }
    await main(page).getByRole("button", { name: "Check", exact: true }).focus();
    await page.keyboard.press("Enter");
  }
  await expect(main(page)).toContainText("Answer shown");
  await expect(main(page).getByText("Answer shown after 3 mistakes", { exact: true })).toBeVisible();
  await expect(main(page).locator("#result-heading")).toBeFocused();
  // None was found, so every group says it was shown.
  await expect(main(page).getByRole("region", { name: "The groups and their verses" }).getByText("Shown", { exact: true })).toHaveCount(3);
  for (const group of [first, second, third]) await expect(main(page).getByRole("region", { name: "The groups and their verses" })).toContainText(group.label);
  expect(await readStore(page, "dailyResults")).toEqual([]);
  expect((await readStore<{ completedActivities: string[] }>(page, "explorations")).some((record) => record.completedActivities.includes(puzzle!.id))).toBe(false);
});
