/**
 * The home dashboard's study card (4.5: below today's puzzle and Connect):
 * one clear way to start studying (one length per investigation), "pick up
 * where you left off" once an investigation is under way, and the latest
 * Discovery Cards once one is finished.
 */
import { expect, test } from "@playwright/test";
import type { DiscoveryCard } from "@/domain/study/user-data";
import { completeInvestigation, expectNoScoring, investigation, openDifficulty, pathSteps, readStore, solveStep, startInvestigation, stepArticle } from "./study-helpers";

const hero = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Your study" });

test("starting to study takes two interactions from the dashboard's study card", async ({ page }) => {
  await page.goto("/");
  const start = hero(page).getByRole("link", { name: /Start this study$/ });
  await expect(start).toBeVisible();
  const href = await start.getAttribute("href");
  const id = href!.split("/").pop()!;
  const suggested = investigation(id);
  await expect(hero(page).getByRole("heading", { level: 2 })).toHaveText(suggested.title);

  // 1: the study card's action; 2: begin with the defaults.
  await start.click();
  await expect(page.getByRole("heading", { level: 1, name: suggested.title })).toBeVisible();
  await page.getByRole("region", { name: "Begin" }).getByRole("button", { name: "Begin", exact: true }).click();
  await expect(stepArticle(page, pathSteps(suggested)[0])).toBeVisible();
  await expectNoScoring(page);
});

test("each investigation has one length: no quick or deep choice anywhere, and an old one is ignored", async ({ page }) => {
  // Saved by 4.2 or earlier.
  await page.addInitScript(() => localStorage.setItem("gospel-labs:preferences", JSON.stringify({ studyLength: "deep" })));
  await page.goto("/");
  await expect(hero(page).getByText("Up next")).toBeVisible();
  await expect(hero(page).getByText(/About 15 min/)).toBeVisible();
  await expect(page.getByRole("group", { name: "How much time do you have?" })).toHaveCount(0);

  await hero(page).getByRole("link", { name: /Start this study$/ }).click();
  await openDifficulty(page);
  await expect(page.getByRole("group", { name: "Difficulty" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Session" })).toHaveCount(0);
  await expect(page.getByText(/about 15 min\./)).toBeVisible();

  await page.goto("/settings/study");
  await expect(page.getByRole("group", { name: "Default difficulty" })).toBeVisible();
  await expect(page.getByText("Preferred session length")).toHaveCount(0);
});

test("an investigation in progress is offered first, and others under Also in progress", async ({ page }) => {
  const first = await startInvestigation(page, "again-and-again", { difficulty: "easy" });
  await solveStep(page, pathSteps(first)[0], "easy");
  await expect(stepArticle(page, pathSteps(first)[1])).toBeVisible();

  await page.goto("/");
  const focus = hero(page);
  await expect(focus.getByText("Pick up where you left off")).toBeVisible();
  await expect(focus.getByRole("heading", { level: 2 })).toHaveText(first.title);
  await expect(focus.getByText(`Step 2 of ${pathSteps(first).length}`, { exact: true })).toBeVisible();
  // No "Also in progress" list yet: the only investigation in progress is already the hero's.
  await expect(page.getByRole("region", { name: "Also in progress" })).toHaveCount(0);

  // A second investigation becomes the most recent; the first moves to "Also in progress".
  const second = await startInvestigation(page, "fear-god-friend", { difficulty: "medium" });
  await page.goto("/");
  await expect(focus.getByRole("heading", { level: 2 })).toHaveText(second.title);
  const continuing = page.getByRole("region", { name: "Also in progress" });
  await expect(continuing.getByRole("article")).toHaveCount(1);
  await expect(continuing.getByRole("link", { name: first.title })).toBeVisible();
  await expect(continuing).toContainText(`Step 2 of ${pathSteps(first).length}`);
  // Neither in-progress investigation is suggested again as a new one.
  const suggested = page.getByRole("region", { name: "Recommended" });
  await expect(suggested.getByRole("link", { name: first.title })).toHaveCount(0);
  await expect(suggested.getByRole("link", { name: second.title })).toHaveCount(0);

  // The investigations page shows the same progress on each card.
  await page.getByRole("link", { name: "All guided studies" }).click();
  const card = (title: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) });
  await expect(card(first.title)).toContainText(`Step 2 of ${pathSteps(first).length}`);
  await expect(card(first.title)).toContainText("Continue");
  await expect(card(second.title)).toContainText(`Step 1 of ${pathSteps(second).length}`);
  await page.goto("/");

  // Continuing goes straight back to the step the learner was on, and Back returns to the investigation's overview.
  await continuing.getByRole("link", { name: first.title }).click();
  await expect(stepArticle(page, pathSteps(first)[1])).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: `Resume · step 2 of ${pathSteps(first).length}` })).toBeVisible();

  // So does the study card's "Continue studying".
  await page.goto("/");
  await focus.getByRole("link", { name: /Continue studying$/ }).click();
  await expect(stepArticle(page, pathSteps(second)[0])).toBeVisible();
});

test("a finished investigation's Discovery Card appears under Your discoveries", async ({ page }) => {
  const done = await completeInvestigation(page, "one-by-one", { difficulty: "medium" });
  const [card] = await readStore<DiscoveryCard>(page, "discoveries");

  await page.goto("/");
  const discoveries = page.getByRole("region", { name: "Your discoveries" });
  await expect(discoveries.getByText("1 discovery", { exact: true })).toBeVisible();
  const item = discoveries.getByRole("article").filter({ hasText: done.title });
  await expect(item).toContainText("Guided study");
  await expect(item).toContainText(done.question);
  await expect(item).toContainText("Saved today");
  // It's no longer in progress, so the hero suggests something new.
  await expect(hero(page).getByText("Pick up where you left off")).toHaveCount(0);
  await expect(discoveries.getByRole("link", { name: "Open your Map" })).toBeVisible();

  await item.getByRole("link", { name: done.title }).click();
  await expect(page).toHaveURL(`/notebook?card=${card.id}`);
  await expect(page.getByRole("heading", { level: 1, name: done.title })).toBeVisible();
});
