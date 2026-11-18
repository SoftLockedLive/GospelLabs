/**
 * Reading is the puzzle: a step opens on its question, with the activity's own passage open under it and
 * pinned in view while answering, so nobody reads before they have a reason to or scrolls up to the verses
 * and back. The step's introduction and other sources are folded below the activity. A hint that names a
 * verse opens it, marked.
 */
import { expect, test, type Locator } from "@playwright/test";
import { activitySourceIds } from "@/domain/study/content-registry";
import { getSource } from "@/lib/study-content";
import { activityAt, activitySection, checkButton, pathSteps, solveStep, startInvestigation, stepArticle } from "./study-helpers";

const top = async (locator: Locator) => (await locator.boundingBox())!.y;

test("a step opens on its question, with the verses open under it and in view while answering", async ({ page }, testInfo) => {
  // Fear and Friendship's first step sorts statements using eight passages, and has two more sources and an introduction.
  const inv = await startInvestigation(page, "fear-god-friend", { difficulty: "easy", length: "quick" });
  const [first, second] = pathSteps(inv, "quick");
  const activity = activityAt(first, "easy");
  const article = stepArticle(page, first);
  const section = activitySection(article, activity);
  const question = section.getByRole("heading", { name: activity.prompt });
  const dock = section.getByRole("region", { name: "Evidence" });
  const toggle = dock.getByRole("button", { name: /^Evidence \(\d+\)/ });

  // The question, then the verses (open, on phones too), then the answer controls.
  await expect(question).toBeInViewport();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(dock.getByRole("heading").first()).toBeVisible();
  await expect(toggle).toBeInViewport();
  expect(await top(question)).toBeLessThan(await top(dock));
  expect(await top(dock)).toBeLessThan(await top(section.getByRole("radio").first()));

  // The introduction and the step's other sources are folded below the activity, one tap each.
  await expect(article.getByText(first.intro!)).toBeHidden();
  await article.getByText("Introduction", { exact: true }).click();
  await expect(article.getByText(first.intro!)).toBeVisible();
  const others = first.sourceIds.filter((id) => !activitySourceIds(activity).includes(id)).map((id) => getSource(id)!);
  expect(others.length).toBeGreaterThan(0);
  await expect(article.getByRole("heading", { name: others[0].label })).toBeHidden();
  await article.getByText(`Also for this step (${others.length})`).click();
  await expect(article.getByRole("heading", { name: others[0].label })).toBeVisible();

  // Scrolled down to answer on a phone: the study bar and the verses are still pinned at the top, and Check is
  // on screen too. Large screens have room for both, so the verses stay in place there and never cover the controls.
  await checkButton(article).scrollIntoViewIfNeeded();
  await expect(checkButton(article)).toBeInViewport();
  if (testInfo.project.name === "mobile") {
    await expect(page.getByRole("button", { name: "Overview" })).toBeInViewport();
    await expect(toggle).toBeInViewport();
    expect(await top(dock)).toBeLessThan(120);

    // A control reached from the keyboard is never hidden under the pinned verses (WCAG 2.4.11).
    const choice = section.getByRole("radio").first();
    await choice.focus();
    await expect(choice).toBeFocused();
    const dockBox = (await dock.boundingBox())!;
    expect(await top(choice)).toBeGreaterThanOrEqual(dockBox.y + dockBox.height - 1);
    await checkButton(article).scrollIntoViewIfNeeded();
  }

  // Hidden, the verses stay hidden on the next step (for this visit).
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await solveStep(page, first, "easy");
  const next = activitySection(stepArticle(page, second), activityAt(second, "easy")).getByRole("region", { name: "Evidence" });
  await expect(next.getByRole("button", { name: /^Evidence \(\d+\)/ })).toHaveAttribute("aria-expanded", "false");
});

test("a hint that names a verse opens it, marked", async ({ page }) => {
  // When Faithful People Suffer's first step at Medium: the first hint names Luke 13:2.
  const inv = await startInvestigation(page, "when-faithful-people-suffer", { difficulty: "medium", length: "quick" });
  const [first] = pathSteps(inv, "quick");
  const activity = activityAt(first, "medium");
  if (activity.type === "reflect") throw new Error("Expected a checked activity");
  expect(activity.hints[0]).toContain("Luke 13:2");
  const verse = getSource("luke-13-1-5")!.verses!.find((v) => v.number === 2)!;
  const section = activitySection(stepArticle(page, first), activity);
  const dock = section.getByRole("region", { name: "Evidence" });
  const toggle = dock.getByRole("button", { name: /^Evidence \(\d+\)/ });

  // Even with the verses hidden, the reference opens them.
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await section.getByRole("button", { name: "Need a hint?" }).click();
  const hint = section.getByRole("list", { name: "Hints" }).getByRole("listitem").first();
  // The hint reads exactly as written; the reference in it is a link to the verse.
  await expect(hint).toHaveText(`Hint 1: ${activity.hints[0]}`);
  await hint.getByRole("button", { name: "Show Luke 13:2" }).click();

  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const marked = dock.locator("mark");
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveText(verse.text);
  await expect(marked).toBeInViewport();
  await expect(marked.locator("xpath=..")).toBeFocused();
});

test("on a phone held sideways, the verses stay in place instead of pinning over the activity", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "A phone held sideways");
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.height, height: size.width });
  const inv = await startInvestigation(page, "fear-god-friend", { difficulty: "easy", length: "quick" });
  const [first] = pathSteps(inv, "quick");
  const dock = activitySection(stepArticle(page, first), activityAt(first, "easy")).getByRole("region", { name: "Evidence" });
  await expect(dock.getByRole("button", { name: /^Evidence \(\d+\)/ })).toHaveAttribute("aria-expanded", "true");
  expect(await dock.evaluate((element) => getComputedStyle(element).position)).toBe("static");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingTop)).toBe("64px");
});
