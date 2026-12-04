/**
 * Escape room (4.10): every room in the content can be got out of with what's in it, as a player would: look at
 * things, open each lock as it comes in sight, and get out. A wrong try says so and costs nothing.
 */
import { expect, test } from "@playwright/test";
import type { DailyResult } from "@/domain/daily/results";
import type { EscapeRoomPuzzle } from "@/domain/daily/schema";
import { DAILY_CONTENT } from "@/lib/daily-content";
import { expectStored } from "./study-helpers";

const rooms = DAILY_CONTENT.puzzles.filter((puzzle): puzzle is EscapeRoomPuzzle & { date: string } => puzzle.type === "escape-room");

for (const room of rooms) {
  test(`${room.id}: opens lock by lock`, async ({ page }, info) => {
    await page.clock.setFixedTime(new Date(`${room.date}T12:00:00Z`));
    await page.goto("/daily");
    const main = page.getByRole("main");
    await expect(page.getByRole("heading", { level: 1, name: "Escape room" })).toBeVisible();
    const { objects, locks } = room.content;
    const things = page.getByRole("list", { name: "The room" });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${room.id}-${info.project.name}.png`, fullPage: true });
    let first = true;
    for (const lock of locks) {
      const owner = objects.find((object) => object.lockId === lock.id)!;
      await things.getByRole("button", { name: new RegExp(`^${owner.label}`) }).click();
      await expect(main.getByRole("heading", { name: owner.label })).toBeFocused();
      const sequence = room.answer.locks.find((item) => item.id === lock.id)!.sequence;
      const enter = async () => {
        if (lock.kind === "word") await main.getByRole("textbox").fill(sequence.join(""));
        if (lock.kind === "order") for (const id of sequence) await main.getByRole("button", { name: lock.items!.find((item) => item.id === id)!.text, exact: true }).click();
        if (lock.kind === "code") for (const [i, digit] of sequence.entries()) for (let n = 0; n < Number(digit); n++) await main.getByRole("button", { name: `Digit ${i + 1} up` }).click();
      };
      if (first && lock.kind === "code") {
        await main.getByRole("button", { name: "Try it" }).click();
        await expect(main.getByText("It doesn’t open.")).toBeVisible();
      }
      if (first) {
        await main.getByRole("button", { name: "Hint", exact: true }).click();
        await expect(main.getByText(lock.hints[0])).toBeVisible();
      }
      if (first && process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${room.id}-lock-${info.project.name}.png`, fullPage: true });
      first = false;
      await enter();
      await main.getByRole("button", { name: "Try it" }).click();
      if (lock !== locks.at(-1)) {
        await expect(main.getByText(lock.opened)).toBeVisible();
        await main.getByRole("button", { name: "Back", exact: true }).click();
      }
    }
    await expect(main.getByRole("heading", { name: "You’re out" })).toBeVisible();
    await expect(main.getByText("Out with 1 hint")).toBeVisible();
    await expectStored<DailyResult>(page, "dailyResults", (records) => records[0]?.type === "escape-room" && records[0].locks === "hnn");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${room.id}-out-${info.project.name}.png`, fullPage: true });
  });
}
