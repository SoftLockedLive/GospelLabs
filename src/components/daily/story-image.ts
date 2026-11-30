/**
 * Draws a story card (domain/daily/story-image.ts) on a 1080×1920 canvas, on the device, in the learner's
 * current look: the game look's chunky tile (a face on a base in the puzzle type's tint), the type's name big,
 * the marks as shapes, then the app's name and address. Nothing leaves the device until the learner shares it.
 */
import { STORY_SIZE, type StoryCard, type StoryMarks } from "@/domain/daily/story-image";

export interface StoryPalette {
  surface: string;
  sunken: string;
  line: string;
  fg: string;
  muted: string;
  tint: string;
  amber: string;
  amberSoft: string;
  sans: string;
  serif: string;
}

/** The look's colours and fonts as they are now, read from `element` (the result, which carries the type's tint). */
export function readPalette(element: Element): StoryPalette {
  const style = getComputedStyle(element);
  const value = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const fg = value("--fg", "#1c1c1c");
  return {
    surface: value("--surface", "#ffffff"),
    sunken: value("--surface-sunken", "#f3f3f0"),
    line: value("--line", "#e3e3df"),
    fg,
    muted: value("--muted", "#4b4b4b"),
    tint: value("--puzzle", fg),
    amber: value("--amber", "#7a5108"),
    amberSoft: value("--amber-soft", "rgb(196 138 32 / 0.14)"),
    sans: value("--font-sans", "system-ui, sans-serif"),
    serif: value("--font-serif", "Georgia, serif"),
  };
}

const { width: W, height: H } = STORY_SIZE;
/** The tile: inside Instagram's safe area (about 250 px top and bottom are covered by its own controls). */
const TILE = { x: 90, y: 360, w: 900, h: 1000, radius: 56, base: 24 };

export function drawStory(ctx: CanvasRenderingContext2D, card: StoryCard, palette: StoryPalette) {
  ctx.fillStyle = palette.sunken;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // The tile's base, then its face: the press-depth edge in the type's tint.
  roundRect(ctx, TILE.x, TILE.y + TILE.base, TILE.w, TILE.h, TILE.radius);
  ctx.fillStyle = palette.tint;
  ctx.fill();
  roundRect(ctx, TILE.x, TILE.y, TILE.w, TILE.h, TILE.radius);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = palette.line;
  ctx.stroke();

  const cx = W / 2;
  ctx.fillStyle = palette.muted;
  ctx.font = `600 40px ${palette.sans}`;
  letterSpaced(ctx, card.kicker.toUpperCase(), cx, TILE.y + 150, 4);

  ctx.fillStyle = palette.fg;
  ctx.font = `500 104px ${palette.serif}`;
  fitText(ctx, card.title, cx, TILE.y + 290, TILE.w - 120, 104, `500 {size}px ${palette.serif}`);

  const marksBottom = drawMarks(ctx, card.marks, palette, TILE.y + 380, TILE.y + TILE.h - 220);

  if (card.words) {
    ctx.fillStyle = palette.fg;
    // Under the marks, near the tile's foot; with no marks, in the middle of the tile.
    const y = card.marks ? Math.max(marksBottom + 120, TILE.y + TILE.h - 140) : TILE.y + TILE.h / 2 + 140;
    fitText(ctx, card.words, cx, y, TILE.w - 120, 56, `600 {size}px ${palette.sans}`);
  }

  ctx.fillStyle = palette.fg;
  ctx.font = `500 76px ${palette.serif}`;
  ctx.fillText(card.app, cx, 1540);
  ctx.fillStyle = palette.muted;
  fitText(ctx, card.link, cx, 1612, W - 180, 40, `400 {size}px ${palette.sans}`);
}

/** The marks, centred between `top` and `bottom`. Returns where they end. */
function drawMarks(ctx: CanvasRenderingContext2D, marks: StoryMarks | null, palette: StoryPalette, top: number, bottom: number): number {
  if (!marks) return top;
  const cx = W / 2;
  if (marks.kind === "grid") {
    const rows = marks.rows;
    const cols = Math.max(...rows.map((row) => row.length), 1);
    const gap = 18;
    const size = Math.min(110, (TILE.w - 160 - gap * (cols - 1)) / cols, (bottom - top - gap * (rows.length - 1)) / rows.length);
    const gridH = rows.length * size + (rows.length - 1) * gap;
    const y0 = top + (bottom - top - gridH) / 2;
    rows.forEach((row, r) => {
      const rowW = row.length * size + (row.length - 1) * gap;
      row.forEach((mark, c) => {
        const x = cx - rowW / 2 + c * (size + gap);
        const y = y0 + r * (size + gap);
        roundRect(ctx, x, y, size, size, 16);
        if (mark === "correct") {
          ctx.fillStyle = palette.fg;
          ctx.fill();
        } else if (mark === "present") {
          ctx.fillStyle = palette.amberSoft;
          ctx.fill();
          ctx.setLineDash([12, 8]);
          ctx.lineWidth = 5;
          ctx.strokeStyle = palette.amber;
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = palette.sunken;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = palette.line;
          ctx.stroke();
        }
      });
    });
    return y0 + gridH;
  }

  const count = marks.kind === "dots" ? marks.total : marks.tries.length;
  const size = Math.min(96, (TILE.w - 160) / Math.max(count, 1) - 24);
  const gap = size * 0.35;
  const rowW = count * size + (count - 1) * gap;
  const y = top + (bottom - top - size) / 2;
  for (let index = 0; index < count; index++) {
    const x = cx - rowW / 2 + index * (size + gap);
    if (marks.kind === "dots") {
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size / 2 - 3, 0, Math.PI * 2);
      if (index < marks.used) {
        ctx.fillStyle = palette.tint;
        ctx.fill();
      } else {
        ctx.lineWidth = 6;
        ctx.strokeStyle = palette.tint;
        ctx.stroke();
      }
    } else if (marks.tries[index] === "found") {
      roundRect(ctx, x, y, size, size, 14);
      ctx.fillStyle = palette.tint;
      ctx.fill();
    } else {
      const inset = size * 0.2;
      ctx.beginPath();
      ctx.moveTo(x + inset, y + inset);
      ctx.lineTo(x + size - inset, y + size - inset);
      ctx.moveTo(x + size - inset, y + inset);
      ctx.lineTo(x + inset, y + size - inset);
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.strokeStyle = palette.muted;
      ctx.stroke();
    }
  }
  return y + size;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Centred text, smaller until it fits `maxWidth`. `font` has "{size}" where the size goes. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, size: number, font: string) {
  let current = size;
  ctx.font = font.replace("{size}", String(current));
  while (current > 24 && ctx.measureText(text).width > maxWidth) {
    current -= 4;
    ctx.font = font.replace("{size}", String(current));
  }
  ctx.fillText(text, x, y);
}

/** Centred spaced capitals (canvas letterSpacing isn't everywhere yet). */
function letterSpaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  const chars = [...text];
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * (chars.length - 1);
  let at = x - total / 2;
  const align = ctx.textAlign;
  ctx.textAlign = "left";
  chars.forEach((char, index) => {
    ctx.fillText(char, at, y);
    at += widths[index] + spacing;
  });
  ctx.textAlign = align;
}

/** The finished picture as a PNG. */
export async function storyBlob(card: StoryCard, palette: StoryPalette): Promise<Blob> {
  // `ready` only waits for faces already requested; ask for the ones the picture uses, so it never falls back.
  const fonts = document.fonts;
  if (fonts) {
    const wanted = [`600 40px ${palette.sans}`, `400 40px ${palette.sans}`, `500 104px ${palette.serif}`];
    await Promise.all(wanted.map((font) => fonts.load(font).catch(() => undefined)));
    await fonts.ready;
  }
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  drawStory(ctx, card, palette);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/png"));
}
