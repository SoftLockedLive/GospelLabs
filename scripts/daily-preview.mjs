/**
 * Makes the daily puzzle's link preview, src/app/daily/opengraph-image.jpg (1200×630, under 300 KB), in the style of the Advent
 * one (scripts/advent-preview.mjs): Tissot's Jesus Teaches the People by the Sea beside "Today's puzzle · with
 * Gospel Labs" and a row of blank puzzle tiles, in the app's own fonts and colours. The tiles carry no letters,
 * so no puzzle or answer is on it, and it never needs remaking when the puzzles change.
 *
 * Run against a served build (npm run build, then node scripts/serve-out.mjs 3222):
 *   node scripts/daily-preview.mjs http://localhost:3222
 * Set CHROMIUM_PATH to use an installed Chromium.
 */
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const base = process.argv[2] ?? "http://localhost:3210";
const out = fileURLToPath(new URL("../src/app/daily/opengraph-image.jpg", import.meta.url));

/** The missing word's three marks (src/components/daily/marks.tsx), as blank tiles: right spot, wrong spot, not in the word. */
const TILE = "width:76px;height:76px;border-radius:12px;box-sizing:border-box";
const TILES = [
  `border:3px solid var(--fg);background:var(--fg)`,
  `border:2px solid var(--line);background:var(--surface-sunken)`,
  `border:3px dashed var(--amber);background:var(--amber-soft)`,
  `border:3px solid var(--fg);background:var(--fg)`,
  `border:2px solid var(--line-strong);background:var(--surface)`,
]
  .map((style) => `<div style="${TILE};${style}"></div>`)
  .join("");

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "light" });
// Any page of the app, for its fonts and colour tokens.
await page.goto(`${base}/offline`);
await page.evaluate((tiles) => {
  document.documentElement.dataset.theme = "light";
  document.body.innerHTML = `
    <div style="position:fixed;inset:0;display:grid;grid-template-columns:560px 1fr;background:#fff">
      <img src="/art/tissot-teaches-by-the-sea-1200.webp" style="width:100%;height:100%;object-fit:cover;object-position:50% 45%">
      <div style="display:flex;flex-direction:column;justify-content:center;padding:0 72px;gap:10px">
        <div class="font-serif" style="font-size:92px;line-height:1.02;font-weight:500;letter-spacing:-0.01em;color:var(--fg)">Today’s puzzle</div>
        <div class="font-serif" style="font-size:46px;line-height:1.2;color:var(--muted)">with Gospel Labs</div>
        <div style="margin-top:40px;display:flex;gap:12px">${tiles}</div>
      </div>
    </div>`;
}, TILES);
await page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map((image) => image.decode()));
});
// A JPEG keeps a painting under 300 KB (WhatsApp drops larger previews; a PNG was 450–650 KB).
await page.screenshot({ path: out, type: "jpeg", quality: 82 });
await browser.close();
console.log(`Wrote ${out}`);
