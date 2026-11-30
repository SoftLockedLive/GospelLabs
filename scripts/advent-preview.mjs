/**
 * Makes the Advent calendar's link preview, src/app/christmas/opengraph-image.jpg (1200×630, under 300 KB): Correggio's Holy
 * Night beside "Advent with Gospel Labs · Dec 1–25", in the app's own fonts and colours. No puzzle or answer is on it.
 *
 * Run against a served build (npm run build, then node scripts/serve-out.mjs 3222):
 *   node scripts/advent-preview.mjs http://localhost:3222
 * Set CHROMIUM_PATH to use an installed Chromium.
 */
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const base = process.argv[2] ?? "http://localhost:3210";
const out = fileURLToPath(new URL("../src/app/christmas/opengraph-image.jpg", import.meta.url));

const STAR = `<svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/></svg>`;

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "light" });
// Any page of the app, for its fonts and colour tokens.
await page.goto(`${base}/offline`);
await page.evaluate((star) => {
  document.documentElement.dataset.theme = "light";
  document.body.innerHTML = `
    <div style="position:fixed;inset:0;display:grid;grid-template-columns:560px 1fr;background:#fff">
      <img src="/art/correggio-holy-night-1200.webp" style="width:100%;height:100%;object-fit:cover;object-position:50% 52%">
      <div style="display:flex;flex-direction:column;justify-content:center;padding:0 72px;gap:10px">
        <div class="font-serif" style="font-size:112px;line-height:1;font-weight:500;letter-spacing:-0.01em;color:var(--fg)">Advent</div>
        <div class="font-serif" style="font-size:46px;line-height:1.2;color:var(--muted)">with Gospel Labs</div>
        <div style="margin-top:36px;display:flex;align-items:center;gap:14px;font-size:40px;font-weight:650;color:var(--season)">${star}<span style="font-family:var(--font-sans)">Dec 1–25</span></div>
      </div>
    </div>`;
}, STAR);
await page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map((image) => image.decode()));
});
// A JPEG keeps a painting under 300 KB (WhatsApp drops larger previews; a PNG was 450–650 KB).
await page.screenshot({ path: out, type: "jpeg", quality: 82 });
await browser.close();
console.log(`Wrote ${out}`);
