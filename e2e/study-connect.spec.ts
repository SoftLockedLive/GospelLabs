/**
 * Connect with Christ: a few quiet minutes. A moment opens at once; the
 * learner can choose a format and step to the previous or next moment; a
 * private note stays on this device; saving to the Notebook is optional.
 * Nothing is counted, timed, or tracked as a streak. (Since 4.0 only the
 * daily puzzle may show a result and a streak; Connect stays unscored.)
 */
import { expect, test, type Page } from "@playwright/test";
import { noticesAt } from "@/domain/study/content-schema";
import type { DiscoveryCard, Exploration } from "@/domain/study/user-data";
import { connectMoment } from "@/domain/study/connect-moment";
import { CHRISTMAS_SERIES } from "@/domain/study/connect-series";
import { artFor, connectArtUse } from "@/lib/art";
import { getSource, listConnectSessions } from "@/lib/study-content";
import { expectNoScoring, expectStored, pick, readStore } from "./study-helpers";
import { putStoredRecord } from "./study-raw-storage";

const sessions = listConnectSessions();
const session = (page: Page) => page.getByRole("main").getByRole("article");
const titleOf = async (page: Page) => (await session(page).getByRole("heading", { level: 2 }).innerText()).trim();
const formats = (page: Page) => page.getByRole("group", { name: "Choose a way to spend these minutes" });
const moments = (page: Page) => page.getByRole("navigation", { name: "Moments" });

/** Walks to the end of a moment: Continue after the passage, then the note is there. */
async function readToTheEnd(page: Page) {
  await session(page).getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("textbox", { name: /Your note/ })).toBeVisible();
}

/** No counters, timers, streaks, or progress meters anywhere on the page. */
async function expectNothingCounted(page: Page) {
  await expect(page.getByRole("timer")).toHaveCount(0);
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await expect(page.getByRole("meter")).toHaveCount(0);
  const text = await page.getByRole("main").innerText();
  // A count of sessions or moments ("3 of 15"), time left, or a streak. (A ticking clock would also change the text, which the caller checks.)
  expect(text).not.toMatch(/\b\d+\s+(sessions?|moments?)\b|\b\d+\s*(of|\/)\s*\d+\b|\bin a row\b|\b(sessions?|minutes?|seconds?)\s+(left|remaining)\b/i);
  await expectNoScoring(page);
}

test("a moment opens at once; formats can be switched and moments stepped through; nothing is counted or timed", async ({ page }) => {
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

  // Next steps to the following See Christ moment, in the order they're written, and Previous comes back.
  const see = sessions.filter((s) => s.format === "see");
  const after = see[(see.findIndex((s) => s.title === seeTitle) + 1) % see.length];
  await moments(page).getByRole("button", { name: "Next moment" }).click();
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(after.title);
  await expect(session(page).getByRole("heading", { level: 2 })).toBeFocused();
  await expectNothingCounted(page);
  await moments(page).getByRole("button", { name: "Previous moment" }).click();
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(seeTitle);
  await moments(page).getByRole("button", { name: "Next moment" }).click();
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(after.title);

  // Walk through to the end: the optional pause is simply there (no button to open or close it), nothing is
  // counted, and nothing changes while waiting.
  await readToTheEnd(page);
  const pause = page.getByRole("group", { name: "A quiet moment" });
  await expect(pause).toBeVisible();
  await expect(pause).toContainText("Be still.");
  await expect(pause.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Take a moment" })).toHaveCount(0);
  const before = await page.getByRole("main").innerText();
  await page.waitForTimeout(2_000);
  expect(await page.getByRole("main").innerText()).toBe(before);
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

test("a moment shows the phrases, witness and questions its session names, with the rest folded under Go deeper", async ({ page }) => {
  // A moment with something left under Go deeper: a phrase and a question beyond the ones it shows.
  const chosen = sessions.find((s) => {
    const m = connectMoment(s);
    return m.reflections.length >= 2 && m.deeper.phrases.length > 0 && m.deeper.questions.length > 0;
  })!;
  const moment = connectMoment(chosen);
  const witness = getSource(chosen.witness!.sourceId)!;
  await page.goto(`/connect?session=${chosen.id}`);
  const article = session(page);
  await article.getByRole("button", { name: "Continue", exact: true }).click();

  // The first phrase to stay with is focused; every phrase and question the moment shows is there.
  // (A phrase can also be marked in the passage, so look in the phrase sections.)
  const staying = article.getByRole("region", { name: moment.reflections.length === 1 ? "A phrase to stay with" : "Phrases to stay with" });
  await expect(staying).toHaveCount(1);
  await expect(staying.getByText(moment.reflection!.phrase, { exact: true })).toBeFocused();
  for (const reflection of moment.reflections) {
    await expect(staying.getByText(reflection.phrase, { exact: true })).toBeVisible();
    await expect(staying.getByText(reflection.prompt, { exact: true })).toBeVisible();
  }
  for (const question of moment.questions) await expect(article.getByRole("region", { name: "Ponder" })).toContainText(question);
  const another = article.getByRole("region", { name: "Another witness" });
  if (moment.witness) {
    await expect(another).toBeVisible();
    await expect(another).toContainText(chosen.witness!.note);
    await expect(another.getByRole("heading", { name: witness.label })).toBeVisible();
    await expect(another.getByText("Suggested by Gospel Labs")).toBeVisible();
  } else {
    await expect(another).toBeHidden();
  }

  // The rest waits, folded.
  const deeper = article.locator("details").filter({ has: page.getByText("Go deeper", { exact: true }) });
  await expect(deeper.getByText(moment.deeper.phrases[0].phrase, { exact: true })).toBeHidden();
  await deeper.getByText("Go deeper", { exact: true }).click();
  for (const phrase of moment.deeper.phrases) await expect(deeper.getByText(phrase.phrase, { exact: true })).toBeVisible();
  for (const question of moment.deeper.questions) await expect(deeper.getByText(question, { exact: true })).toBeVisible();

  // The end offers the next moment.
  await moments(page).getByRole("button", { name: "Next moment" }).click();
  const sameFormat = sessions.filter((s) => s.format === chosen.format);
  await expect(article.getByRole("heading", { level: 2 })).toHaveText(sameFormat[(sameFormat.indexOf(chosen) + 1) % sameFormat.length].title);
  await expectNothingCounted(page);
});

test("a moment shows its painting, with its credit, where one fits", async ({ page }) => {
  const paired = sessions.find((s) => artFor(connectArtUse(s.id)))!;
  const artwork = artFor(connectArtUse(paired.id))!;
  await page.goto(`/connect?session=${paired.id}`);
  const figure = session(page).getByRole("figure");
  await expect(figure.getByRole("img", { name: artwork.alt })).toBeVisible();
  await expect(figure).toContainText(artwork.artist);

  const unpaired = sessions.find((s) => !artFor(connectArtUse(s.id)))!;
  await page.goto(`/connect?session=${unpaired.id}`);
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(unpaired.title);
  await expect(session(page).getByRole("figure")).toHaveCount(0);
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

test("Home's Connect card shows the moment /connect opens, and follows Next", async ({ page }) => {
  // Outside December: Home's Advent row counts its days ("day 4 of 25").
  await page.clock.install({ time: new Date("2026-11-30T12:00:00Z") });
  await page.goto("/connect");
  const opened = await titleOf(page);
  await page.goto("/");
  const card = page.getByRole("article").filter({ has: page.getByRole("link", { name: "Connect with Christ" }) });
  await expect(card).toContainText(opened);

  await page.goto("/connect");
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(opened);
  await moments(page).getByRole("button", { name: "Next moment" }).click();
  await expect(session(page).getByRole("heading", { level: 2 })).not.toHaveText(opened);
  const next = await titleOf(page);
  await expectStored<Exploration>(page, "explorations", (records) => records.some((r) => r.contentId === sessions.find((s) => s.title === next)!.id));
  await page.goto("/");
  await expect(card).toContainText(next);
  await expectNothingCounted(page);
});

test("Dec 1–Jan 6, Connect offers the Christmas moments first, in order; outside those dates it doesn't", async ({ page }) => {
  // The tests run in UTC (playwright.config.ts), so these are the learner's local dates.
  const series = CHRISTMAS_SERIES.sessionIds.map((id) => sessions.find((s) => s.id === id)!);
  const christmas = formats(page).getByRole("radio", { name: /^Christmas/ });

  await page.clock.setFixedTime(new Date("2026-11-30T23:30:00Z"));
  await page.goto("/connect");
  await expect(session(page)).toBeVisible();
  await expect(christmas).toHaveCount(0);

  await page.clock.setFixedTime(new Date("2026-12-01T00:30:00Z"));
  await page.goto("/connect");
  await expect(christmas).toBeChecked();
  await expect(christmas).toHaveAccessibleName(/Today’s pick/);
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(series[0].title);
  await expect(session(page).getByRole("figure")).toContainText(artFor(connectArtUse(series[0].id))!.artist);

  // Next walks the series in its order, whatever format each moment is.
  await moments(page).getByRole("button", { name: "Next moment" }).click();
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(series[1].title);
  await expect(christmas).toBeChecked();
  await moments(page).getByRole("button", { name: "Previous moment" }).click();
  await moments(page).getByRole("button", { name: "Previous moment" }).click();
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(series[series.length - 1].title);

  // The formats are still there.
  await pick(formats(page).getByRole("radio", { name: /^Understand Christ/ }));
  expect(sessions.filter((s) => s.format === "understand").map((s) => s.title)).toContain(await titleOf(page));
  await expectNothingCounted(page);

  // Home's card offers the same moment, and the next day the series goes on from the first moment not yet opened.
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00Z"));
  await page.goto("/connect");
  await expect(christmas).toBeChecked();
  await expect(session(page).getByRole("heading", { level: 2 })).toHaveText(series[2].title);
  await page.goto("/");
  await expect(page.getByRole("article").filter({ has: page.getByRole("link", { name: "Connect with Christ" }) })).toContainText(series[2].title);

  await page.clock.setFixedTime(new Date("2027-01-06T23:30:00Z"));
  await page.goto("/connect");
  await expect(christmas).toBeVisible();
  await page.clock.setFixedTime(new Date("2027-01-07T00:30:00Z"));
  await page.goto("/connect");
  await expect(session(page)).toBeVisible();
  await expect(christmas).toHaveCount(0);
});
