/**
 * Personal Study (4.2): the Study tab's "Read & reflect" (4.4) opens a start page; a topic narrows the passages,
 * a passage opens in Scripture Explorer, and a highlight with a note, the saved passage, and a journal
 * entry all land in the Notebook.
 */
import { expect, test, type Page } from "@playwright/test";
import { bundlePassage } from "@/domain/study/explorer";
import { getPassage, getSource, listPassages, STUDY_CONTENT } from "@/lib/study-content";
import { readStore } from "./study-helpers";

const PASSAGE_ID = "he-will-take-upon-him";
const passage = getPassage(PASSAGE_ID)!;
const reference = getSource(passage.sourceId)!.label;
const atonement = bundlePassage(STUDY_CONTENT, passage).themes["atonement"]!.label;
const aboutAtonement = listPassages().filter((p) => p.themes.some((t) => t.conceptId === "atonement"));

const word = (page: Page, verse: number, text: string) =>
  page
    .getByRole("group", { name: `${reference}, words you can highlight` })
    .locator(`[data-verse="${verse}"]`)
    .getByRole("button", { name: text, exact: true });

test("Read & reflect starts from a passage, narrowed by a topic, and everything lands in the Notebook", async ({ page }) => {
  await page.goto("/study");
  await page.locator("main").getByRole("link", { name: /^Read & reflect/ }).click();
  await expect(page).toHaveURL("/study/personal");
  await expect(page.getByRole("heading", { level: 1, name: "Read & reflect" })).toBeVisible();

  // Every passage is listed; a topic narrows the list, and tapping it again shows them all.
  const passages = page.getByRole("region", { name: "Pick a passage" }).getByRole("link");
  await expect(passages).toHaveCount(listPassages().length);
  const topic = page.getByRole("list", { name: "Topics" }).getByRole("button", { name: atonement, exact: true });
  await topic.click();
  await expect(topic).toHaveAttribute("aria-pressed", "true");
  await expect(passages).toHaveCount(aboutAtonement.length);
  await topic.click();
  await expect(passages).toHaveCount(listPassages().length);
  await topic.click();

  // The passage opens in Scripture Explorer.
  await passages.filter({ hasText: passage.title }).click();
  await expect(page).toHaveURL(`/explore/${PASSAGE_ID}`);
  await expect(word(page, 11, "suffering")).toBeEnabled();

  // Highlight with a note.
  await word(page, 11, "suffering").click();
  await word(page, 11, "afflictions").click();
  const editor = page.getByRole("region", { name: /^New highlight/ });
  await editor.getByRole("textbox", { name: /^Note/ }).fill("He knows mine too.");
  await editor.getByRole("button", { name: "Save highlight" }).click();
  await expect(editor).toHaveCount(0);

  // Save the scripture to the Notebook.
  await page.getByRole("button", { name: "Save to Notebook" }).click();
  await expect(page.getByText("Saved to your Notebook.")).toBeVisible();

  // A journal entry, linked to the passage.
  await page.getByRole("button", { name: "Write in your journal" }).click();
  const sheet = page.getByRole("dialog", { name: "Write in your journal" });
  await expect(sheet).toContainText(`${passage.title} · Scripture Explorer`);
  await sheet.getByRole("textbox", { name: "Your entry" }).fill("I don't have to carry it alone.");
  await sheet.getByRole("button", { name: "Save to journal" }).click();
  await expect(sheet.getByText("Saved to your journal.")).toBeVisible();
  const [entry] = await readStore<{ link?: { kind: string; contentId: string } }>(page, "journal");
  expect(entry.link).toMatchObject({ kind: "passage", contentId: PASSAGE_ID });
  await sheet.getByRole("link", { name: "Open your journal" }).click();

  // The Journal has the entry and the highlight note; the Notebook has the Discovery Card.
  await expect(page).toHaveURL("/notebook?view=journal");
  const feed = page.getByRole("region", { name: "Everything you’ve written" });
  await expect(feed.getByText("I don't have to carry it alone.")).toBeVisible();
  await expect(feed.getByText("He knows mine too.").first()).toBeVisible();
  await page.goto("/notebook");
  await expect(page.getByRole("link", { name: new RegExp(passage.title) }).first()).toBeVisible();

  // Back on the start page, the passage shows as started.
  await page.goto("/study/personal");
  await expect(page.getByRole("region", { name: "Pick a passage" }).getByRole("link").filter({ hasText: passage.title })).toContainText("Started");
});

test("Read & reflect can start with writing, too", async ({ page }) => {
  await page.goto("/study/personal");
  await page.getByRole("button", { name: "Write in your journal" }).click();
  const sheet = page.getByRole("dialog", { name: "Write in your journal" });
  await sheet.getByRole("textbox", { name: "Your entry" }).fill("What should I study next?");
  await sheet.getByRole("button", { name: "Save to journal" }).click();
  await expect(sheet.getByText("Saved to your journal.")).toBeVisible();
  const [entry] = await readStore<{ text: string; link?: unknown }>(page, "journal");
  expect(entry).toMatchObject({ text: "What should I study next?" });
  expect(entry.link).toBeUndefined();
});
