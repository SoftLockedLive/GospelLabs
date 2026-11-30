/**
 * 4.4's Study modes: Puzzles (puzzle packs and past daily puzzles) and Case files (mark each passage, put it
 * together, build the conclusion, and land on a Discovery Card). Pack puzzles never touch the daily streak or
 * history; what's kept is which pack puzzles were solved, and a case file's progress survives a reload.
 */
import { expect, test, type Page } from "@playwright/test";
import type { VerseDetectivePuzzle, VerseWordlePuzzle } from "@/domain/daily/schema";
import { PUZZLE_PACKS } from "@/lib/puzzle-packs";
import { getCaseFile } from "@/lib/study-content";
import { activitySection, answer, checkButton, expectNoScoring, expectStored, fitsTheEvidence, readStore } from "./study-helpers";

const main = (page: Page) => page.getByRole("main");
const miracles = PUZZLE_PACKS.find((pack) => pack.id === "miracles-of-jesus")!;
const lazarus = miracles.puzzles.find((puzzle) => puzzle.id === "lazarus-come-forth") as VerseDetectivePuzzle;
const lazarusAnswer = lazarus.content.phrases.find((phrase) => phrase.id === lazarus.answer.phraseId)!;
const lazarusDecoy = lazarus.content.phrases.find((phrase) => phrase.id !== lazarus.answer.phraseId)!;
const phraseButton = (page: Page, text: string) => main(page).getByRole("button", { name: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });
const cheer = miracles.puzzles.find((puzzle) => puzzle.id === "matthew-14-27") as VerseWordlePuzzle;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-04T12:00:00Z"));
});

test("Puzzles: today's puzzle, the packs, and past puzzles, each with its own way in", async ({ page }) => {
  await page.goto("/study");
  await main(page).getByRole("link", { name: /^Puzzles/ }).click();
  await expect(page).toHaveURL("/study/puzzles");
  await expect(page.getByRole("heading", { level: 1, name: "Puzzles" })).toBeVisible();
  await expect(main(page).getByRole("link", { name: /Play/ }).first()).toHaveAttribute("href", "/daily");
  const packs = main(page).getByRole("region", { name: "Puzzle packs" });
  for (const pack of PUZZLE_PACKS) await expect(packs.getByRole("link", { name: new RegExp(`^${pack.title}`) })).toBeVisible();
  const past = main(page).getByRole("region", { name: "Past puzzles" });
  await expect(past.getByRole("list").getByRole("link")).toHaveCount(3);
  await expect(past.getByRole("list").getByRole("link").first()).toHaveAttribute("href", "/daily?date=2026-12-03");
  await main(page).getByRole("link", { name: "All past puzzles" }).click();
  await expect(page).toHaveURL("/daily/history");
});

test("a pack puzzle plays like the daily one, is marked solved, and never touches the streak", async ({ page }) => {
  await page.goto("/study/puzzles");
  await main(page).getByRole("link", { name: /^Miracles of Jesus/ }).click();
  await expect(page).toHaveURL("/study/puzzles?pack=miracles-of-jesus");
  await expect(page.getByRole("heading", { level: 1, name: "Miracles of Jesus" })).toBeVisible();
  const list = main(page).getByRole("list", { name: "Puzzles in this pack" });
  await expect(list.getByRole("link")).toHaveCount(miracles.puzzles.length);

  await list.getByRole("link", { name: new RegExp(lazarus.title) }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Verse detective" })).toBeVisible();
  await expect(main(page)).toContainText(`Miracles of Jesus · 2 of ${miracles.puzzles.length}`);
  await phraseButton(page, lazarusDecoy.phrase).click();
  await expect(main(page).getByText(/^Not this one\./)).toBeVisible();
  await phraseButton(page, lazarusAnswer.phrase).click();

  await expect(main(page).getByRole("heading", { level: 2, name: `“${lazarusAnswer.phrase}”` })).toBeVisible();
  await expect(main(page).getByText("Found it in 2 taps", { exact: true })).toBeVisible();
  // No sharing and no streak for a pack puzzle.
  await expect(main(page).getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
  await expect(main(page).locator("[data-daily-streak]")).toHaveCount(0);
  await expectNoScoring(page);
  await expectStored<{ id: string; kind: string; completedActivities: string[]; dataVersion: number }>(
    page,
    "explorations",
    (records) => records.some((record) => record.id === "puzzle-pack:miracles-of-jesus" && record.completedActivities.includes("lazarus-come-forth") && record.dataVersion === 2),
  );
  expect(await readStore(page, "dailyResults")).toEqual([]);

  // Save it as a Discovery Card, from a pack.
  await main(page).getByRole("button", { name: "Save as a Discovery Card" }).click();
  await expect(main(page)).toContainText("Saved as a Discovery Card.");
  await expectStored<{ origin: { kind: string; contentId: string } }>(page, "discoveries", (cards) => cards.some((card) => card.origin.kind === "pack-puzzle" && card.origin.contentId === "lazarus-come-forth"));

  // On to the next one, and back in the pack it shows as solved.
  await main(page).getByRole("link", { name: "Next puzzle" }).click();
  await expect(page).toHaveURL(/puzzle=mark-10-52/);
  await page.goto("/study/puzzles?pack=miracles-of-jesus");
  await expect(main(page).getByRole("list", { name: "Puzzles in this pack" }).getByRole("link", { name: /Solved$/ })).toHaveCount(1);
  // A solved row shows its answer (here the verse reference) in place of the title.
  await expect(main(page).getByRole("list", { name: "Puzzles in this pack" }).getByRole("listitem").nth(1)).toContainText("Solved");
  await page.goto("/study/puzzles");
  await expect(main(page).getByRole("link", { name: /^Miracles of Jesus/ })).toContainText("1 solved");
});

test("a missing-word pack puzzle is solved by typing the word from the verse", async ({ page }) => {
  await page.goto(`/study/puzzles?puzzle=${cheer.id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Missing word" })).toBeVisible();
  const keyboard = main(page).getByRole("group", { name: "Keyboard" });
  for (const letter of cheer.answer.word) await keyboard.getByRole("button", { name: new RegExp(`^${letter.toUpperCase()}(,|$)`) }).click();
  await keyboard.getByRole("button", { name: "Enter guess" }).click();
  await expect(main(page).getByRole("heading", { level: 2, name: cheer.answer.word })).toBeVisible();
  expect(await readStore(page, "dailyResults")).toEqual([]);
});

test("a case file: mark each passage, put it together, build the conclusion, and land on a Discovery Card", async ({ page }) => {
  const caseFile = getCaseFile("why-parables")!;
  await page.goto("/study");
  await main(page).getByRole("link", { name: /^Case files/ }).click();
  await expect(page).toHaveURL("/study/cases");
  await main(page).getByRole("link", { name: new RegExp(caseFile.question.replace("?", "\\?")) }).click();
  await expect(page).toHaveURL(`/study/cases/${caseFile.id}`);
  await expect(page.getByRole("heading", { level: 1, name: caseFile.question })).toBeVisible();

  const board = main(page).getByRole("region", { name: "The evidence" });
  const slips = board.getByRole("button");
  await expect(slips).toHaveCount(caseFile.evidence.length + 2);
  // A locked slip stays focusable and says why; tapping it does nothing.
  const locked = board.getByRole("button", { name: /^Put it together/ });
  await expect(locked).toBeDisabled();
  await expect(locked).toHaveAttribute("aria-disabled", "true");
  await expect(locked).toContainText("Mark every passage first");
  await locked.click({ force: true });
  await expect(page.getByRole("heading", { level: 1, name: caseFile.question })).toBeVisible();

  // The first passage: the verses open above its statements.
  await slips.first().click();
  const first = caseFile.evidence[0];
  await expect(page.getByRole("heading", { level: 1, name: first.title })).toBeVisible();
  await expect(main(page).locator(`[data-source="${first.sourceId}"]`)).toContainText(caseFile.sources.find((source) => source.id === first.sourceId)!.verses![0].text.slice(0, 30));
  const section = activitySection(page, first.activity);
  await answer(page, section, first.activity);
  await checkButton(section).click();
  await expect(fitsTheEvidence(section)).toBeVisible();

  // A reload keeps the marked passage.
  await expectStored<{ id: string; completedActivities: string[] }>(page, "explorations", (records) =>
    records.some((record) => record.id === `case-file:${caseFile.id}` && record.completedActivities.includes(first.activity.id)),
  );
  await page.reload();
  await expect(board.getByRole("button", { name: new RegExp(`^Evidence 1.*Marked`) })).toBeVisible();

  // A skipped passage shows as skipped, and stays skipped when reopened and tried again, until it's finished.
  await board.getByRole("button", { name: /^Evidence 2/ }).click();
  await main(page).getByRole("button", { name: /^Skip this step/ }).click();
  await main(page).getByRole("button", { name: "Back to the case board" }).click();
  await expect(board.getByRole("button", { name: /^Evidence 2.*Skipped/ })).toBeVisible();
  await board.getByRole("button", { name: /^Evidence 2/ }).click();
  await main(page).getByRole("radio").first().check();
  await page.waitForTimeout(1200);
  await main(page).getByRole("button", { name: /^Case board/ }).click();
  await expect(board.getByRole("button", { name: /^Evidence 2.*Skipped/ })).toBeVisible();

  // The rest of the passages, then Put it together and the conclusion.
  for (const [index, item] of caseFile.evidence.entries()) {
    if (index === 0) continue;
    await board.getByRole("button", { name: new RegExp(`^Evidence ${index + 1}`) }).click();
    const step = activitySection(page, item.activity);
    await answer(page, step, item.activity);
    await checkButton(step).click();
    await expect(fitsTheEvidence(step)).toBeVisible();
    await main(page).getByRole("button", { name: "Back to the case board" }).click();
  }
  await board.getByRole("button", { name: /^Put it together/ }).click();
  const connect = activitySection(page, caseFile.connect);
  await answer(page, connect, caseFile.connect);
  await checkButton(connect).click();
  await expect(fitsTheEvidence(connect)).toBeVisible();
  await main(page).getByRole("button", { name: "Your conclusion" }).click();
  const conclusion = activitySection(page, caseFile.conclusion);
  await answer(page, conclusion, caseFile.conclusion);
  await checkButton(conclusion).click();
  await expect(fitsTheEvidence(conclusion)).toBeVisible();
  await main(page).getByRole("button", { name: "See what you found" }).click();

  await expect(main(page).getByRole("region", { name: "What the evidence shows" })).toContainText(caseFile.conclusion.statement);
  await expect(main(page)).toContainText("Saved as a Discovery Card.");
  await expectNoScoring(page);
  const [card] = (await readStore<{ id: string; origin: { kind: string; contentId: string }; dataVersion: number }>(page, "discoveries")).filter((item) => item.origin.kind === "case-file");
  expect(card).toMatchObject({ origin: { contentId: caseFile.id }, dataVersion: 3 });
  // A finished case without its card (here, deleted behind the app's back) gets it back on the board.
  await page.evaluate(
    (id) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("gospel-labs");
        request.onsuccess = () => {
          const tx = request.result.transaction("discoveries", "readwrite");
          tx.objectStore("discoveries").delete(id);
          tx.oncomplete = () => {
            request.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        request.onerror = () => reject(request.error);
      }),
    card.id,
  );
  await page.reload();
  await expect(main(page)).toContainText("Saved as a Discovery Card.");
  await expectStored<{ origin: { kind: string } }>(page, "discoveries", (cards) => cards.filter((item) => item.origin.kind === "case-file").length === 1);
  await page.reload();
  await main(page).getByRole("link", { name: "Open in Notebook" }).click();
  await expect(page).toHaveURL(/\/notebook\?card=/);
  await expect(main(page)).toContainText(caseFile.title);
  await expect(main(page).getByRole("link", { name: "Open the case file" })).toHaveAttribute("href", `/study/cases/${caseFile.id}`);
});
