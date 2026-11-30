/**
 * Home's Connect with Christ card opens its page when tapped anywhere on the
 * card, not only on its title (the 2.0 bug where its link only covered its
 * heading). Scripture Explorer and Character of Christ moved to the Study tab
 * in 4.1 (e2e/study-hub.spec.ts). Since 4.5 it comes right after today's puzzle.
 */
import { expect, test } from "@playwright/test";

const CARDS = [
  { name: "Connect with Christ (today's session)", path: "/connect", tap: /^Today · / },
] as const;

for (const card of CARDS) {
  test(`tapping the ${card.name} card away from its title opens ${card.path}`, async ({ page }) => {
    await page.goto("/");
    const target = page.getByText(card.tap).first();
    await expect(target).toBeVisible();
    await target.scrollIntoViewIfNeeded();
    // Tap where the text is, as a person would: the card's link covers the whole card, so the tap lands on it.
    const box = await target.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page).toHaveURL(new RegExp(`${card.path}$`));
  });
}

test("today's Connect with Christ moment comes right after today's puzzle", async ({ page }) => {
  // 4.5: it replaced the "Only a few minutes?" link under the old study card.
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^Only a few minutes\?/ })).toHaveCount(0);
  const connect = page.getByRole("main").getByRole("link", { name: "Connect with Christ" });
  await expect(connect).toHaveAttribute("href", "/connect");
  const study = page.getByRole("region", { name: "Your study" });
  expect((await connect.boundingBox())!.y).toBeLessThan((await study.boundingBox())!.y);
});
