/**
 * Connect with Christ: a few quiet minutes. A session opens at once; the
 * learner can choose a format or ask for a different session; a private note
 * stays on this device; saving to the Notebook is optional. Nothing is
 * counted, timed, or tracked as a streak.
 */
import { expect, test, type Page } from "@playwright/test";
import { noticesAt } from "@/domain/study/content-schema";
import type { DiscoveryCard, Exploration } from "@/domain/study/user-data";
import { getSource, listConnectSessions } from "@/lib/study-content";
import { expectNoScoring, expectStored, pick, readStore } from "./study-helpers";
import { putStoredRecord } from "./study-raw-storage";

const sessions = listConnectSessions();
const session = (page: Page) => page.getByRole("main").getByRole("article");
const titleOf = async (page: Page) => (await session(page).getByRole("heading", { level: 2 }).innerText()).trim();
const formats = (page: Page) => page.getByRole("group", { name: "Choose a way to spend these minutes" });

/** Walks to the end of a session: Next phrase or Continue until the note appears. */
async function readToTheEnd(page: Page) {
  const note = page.getByRole("textbox", { name: /Your note/ });
  const next = session(page).getByRole("button", { name: /^(Continue|Next phrase)$/ });
  for (let i = 0; i < 12 && !(await note.isVisible()); i++) await next.click();
  await expect(note).toBeVisible();
}

/** No counters, timers, streaks, or progress meters anywhere on the page. */
async function expectNothingCounted(page: Page) {
  await expect(page.getByRole("timer")).toHaveCount(0);
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await expect(page.getByRole("meter")).toHaveCount(0);
  const text = await page.getByRole("main").innerText();
  // A count of sessions, time left, or a streak. (A ticking clock would also change the text, which the caller checks.)
  expect(text).not.toMatch(/\b\d+\s+sessions?\b|\bin a row\b|\b(sessions?|minutes?|seconds?)\s+(left|remaining)\b/i);
  await expectNoScoring(page);
}

test("a session opens at once; formats can be switched and another session shown; nothing is counted or timed", async ({ page }) => {
  await page.goto("/connect");
  await expect(page.getByRole("heading", { level: 1, name: "Connect with Christ" })).toBeVisible();
  await expect(session(page)).toBeVisible();
  const first = await titleOf(page);
  expect(sessions.map((s) => s.title)).toContain(first);

  // Choose "See Christ": a See session appears.
  await pick(formats(page).getByRole("radio", { name: /^See Christ/ }));
  await expect(formats(page).getByRole("radio", { name: /^See Christ/ })).toBeChecked();
  const seeTitle = await titleOf(page);
  expect(sessions.filter((s) => s.format === "see").map((s) => s.title)).toContain(seeTitle);

  // "Show me a different one" changes the session.
  await page.getByRole("button", { name: "Show me a different one" }).first().click();
  await expect(session(page).getByRole("heading", { level: 2 })).not.toHaveText(seeTitle);
  expect(sessions.map((s) => s.title)).toContain(await titleOf(page));

  // Walk through to the end, with the optional pause: still nothing counted, and nothing changes while waiting.
  await readToTheEnd(page);
  await page.getByRole("button", { name: "Take a moment" }).click();
  await expect(page.getByRole("group", { name: "A quiet moment" })).toBeFocused();
  const before = await page.getByRole("main").innerText();
  await page.waitForTimeout(2_000);
  expect(await page.getByRole("main").innerText()).toBe(before);
  await page.getByRole("button", { name: "Continue when you’re ready" }).click();
  await expectNothingCounted(page);

  // The only thing recorded is which sessions were opened (for rotation): no durations or counts.
  const explorations = await readStore<Exploration>(page, "explorations");
  expect(explorations.length).toBeGreaterThanOrEqual(2);
  for (const record of explorations) {
    expect(record.kind).toBe("connect");
    expect(JSON.stringify(record)).not.toMatch(/duration|seconds|streak|count/i);
  }
});

test("a private note stays on this device, and saving to the Notebook is optional", async ({ page }) => {
  const chosen = sessions.find((s) => s.format === "reflect") ?? sessions[0];
  const source = getSource(chosen.sourceId)!;
  await page.goto(`/connect?session=${chosen.id}`);
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(chosen.title);
  await readToTheEnd(page);

  const note = page.getByRole("textbox", { name: /Your note/ });
  await note.fill("He invites me to come as I am.");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  // Nothing went to the Notebook on its own.
  expect(await readStore(page, "discoveries")).toEqual([]);

  await page.goto(`/connect?session=${chosen.id}`);
  await readToTheEnd(page);
  await expect(note).toHaveValue("He invites me to come as I am.");

  // Optional: keep the scripture, with the note, in the Notebook.
  const include = page.getByRole("checkbox", { name: "Include my note" });
  await expect(include).toBeChecked();
  await page.getByRole("button", { name: "Save to Notebook" }).click();
  await expect(page.getByText(`${chosen.title} is in your Notebook.`)).toBeVisible();
  const [card] = await readStore<DiscoveryCard>(page, "discoveries");
  expect(card).toMatchObject({ origin: { kind: "connect", contentId: chosen.id }, notes: "He invites me to come as I am." });

  await page.getByRole("link", { name: "Open in Notebook" }).click();
  await expect(page.getByRole("heading", { level: 1, name: card.title })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /Your note/ })).toHaveValue("He invites me to come as I am.");
  await expect(page.getByRole("complementary", { name: "Sources explored" })).toContainText(source.label);
});

const storedSession = async (page: Page, id: string) => (await readStore<Exploration>(page, "explorations")).find((record) => record.id === id);

test("a note typed just before leaving is saved, and opening the session again isn't counted as an edit", async ({ page }) => {
  const chosen = sessions.find((s) => s.format === "see") ?? sessions[0];
  const id = `connect:${chosen.id}`;
  await page.goto(`/connect?session=${chosen.id}`);
  await readToTheEnd(page);
  await page.getByRole("textbox", { name: /Your note/ }).fill("Seen, and not hurried.");
  // Leave at once, before the pause in typing that would save it.
  await page.getByRole("link", { name: "Close and return Home" }).click();
  await expect(page).toHaveURL("/");
  await expectStored<Exploration>(page, "explorations", (records) => records.some((r) => r.id === id && r.note === "Seen, and not hurried."));
  const written = (await storedSession(page, id))!;

  await page.goto(`/connect?session=${chosen.id}`);
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(chosen.title);
  await expect.poll(async () => (await storedSession(page, id))?.lastOpenedAt ?? "").not.toBe(written.lastOpenedAt ?? "");
  // A backup merge keeps the more recently updated copy, so opening must not make this copy look newer than its note.
  expect(await storedSession(page, id)).toMatchObject({ firstAt: written.firstAt, updatedAt: written.updatedAt, note: "Seen, and not hurried." });
  await readToTheEnd(page);
  await expect(page.getByRole("textbox", { name: /Your note/ })).toHaveValue("Seen, and not hurried.");
});

test("a note is never saved over a session record that can't be read", async ({ page }) => {
  const chosen = sessions.find((s) => s.format === "reflect") ?? sessions[0];
  const id = `connect:${chosen.id}`;
  await page.goto(`/connect?session=${chosen.id}`);
  await expectStored<Exploration>(page, "explorations", (records) => records.some((r) => r.id === id));
  const damaged = {
    id,
    kind: "connect",
    contentId: chosen.id,
    firstAt: "not a date",
    updatedAt: "2026-10-20T10:00:00.000Z",
    completedActivities: [],
    vocabulary: [],
    highlights: [],
    note: "A note to keep",
  };
  await putStoredRecord(page, "explorations", damaged);
  await page.reload();
  await readToTheEnd(page);

  const note = page.getByRole("textbox", { name: /Your note/ });
  await note.fill("A new thought");
  await note.blur();
  await expect(page.getByText(/Your note couldn’t be saved\. Some saved study data couldn’t be read/)).toBeVisible();
  await expect(note).toHaveValue("A new thought");
  expect(await storedSession(page, id)).toEqual(damaged);
});

test("a session slows down: its phrases come one at a time, then another witness, then Ponder", async ({ page }) => {
  const chosen = sessions.find((s) => s.format === "reflect" && s.phrases.length >= 3) ?? sessions[0];
  const witness = getSource(chosen.witness!.sourceId)!;
  await page.goto(`/connect?session=${chosen.id}`);
  const article = session(page);
  await article.getByRole("button", { name: "Continue", exact: true }).click();

  const phrases = article.getByRole("region", { name: "Phrase by phrase" });
  await expect(phrases.getByRole("heading", { name: "Phrase by phrase" })).toBeFocused();
  await expect(phrases.getByRole("listitem")).toHaveCount(1);
  await expect(phrases.getByRole("listitem").first()).toContainText(chosen.phrases[0].prompt);
  for (let shown = 2; shown <= chosen.phrases.length; shown++) {
    await phrases.getByRole("button", { name: "Next phrase" }).click();
    await expect(phrases.getByRole("listitem")).toHaveCount(shown);
    await expect(phrases.getByText(chosen.phrases[shown - 1].phrase, { exact: true })).toBeFocused();
  }
  await expect(article.getByRole("region", { name: "Another witness" })).toHaveCount(0);
  await phrases.getByRole("button", { name: "Continue", exact: true }).click();

  const another = article.getByRole("region", { name: "Another witness" });
  await expect(another.getByRole("heading", { name: "Another witness" })).toBeFocused();
  await expect(another).toContainText(chosen.witness!.note);
  await expect(another.getByRole("heading", { name: witness.label })).toBeVisible();
  await expect(another.getByText("Suggested by Gospel Labs")).toBeVisible();
  await another.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(article.getByRole("heading", { name: "Ponder" })).toBeFocused();
  await expectNothingCounted(page);
});

test("in See Christ, each detail worth noticing opens from its phrase in the verses", async ({ page }) => {
  const chosen = sessions.find((s) => s.id === "jesus-wept")!;
  const details = noticesAt(chosen.notice);
  expect(details).toHaveLength(chosen.notice.length);
  await page.goto(`/connect?session=${chosen.id}`);
  const scripture = session(page).getByRole("region", { name: getSource(chosen.sourceId)!.label });
  await expect(scripture.getByText("Suggested by Gospel Labs")).toBeVisible();

  for (const [index, detail] of details.entries()) {
    const phrase = scripture.getByRole("button", { name: detail.phrase, exact: true });
    const note = scripture.getByText(detail.text, { exact: true });
    await expect(phrase).toHaveAttribute("aria-expanded", "false");
    await expect(note).toBeHidden();
    // By touch or from the keyboard.
    if (index % 2) {
      await phrase.focus();
      await page.keyboard.press("Enter");
    } else {
      await phrase.click();
    }
    await expect(phrase).toHaveAttribute("aria-expanded", "true");
    await expect(note).toBeVisible();
  }
  // Tapping a phrase again folds its detail away.
  await scripture.getByRole("button", { name: details[0].phrase, exact: true }).click();
  await expect(scripture.getByText(details[0].text, { exact: true })).toBeHidden();

  // With every detail in the verses, there's no list of them to read after the scripture.
  await readToTheEnd(page);
  await expect(session(page).getByRole("heading", { name: "Details worth noticing" })).toHaveCount(0);
  await expectNothingCounted(page);
});
