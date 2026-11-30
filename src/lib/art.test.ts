import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ADVENT_ART } from "./advent-art";
import { ARTWORKS, ART_USES, artSrc } from "./art";
import { USED_ART_SLUGS, artFiles } from "./art-files";

const publicFile = (url: string) => join(process.cwd(), "public", url);

/** Width and height of a lossy or lossless WebP, read from its header. */
function webpSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(file);
  const chunk = bytes.toString("ascii", 12, 16);
  if (chunk === "VP8 ") return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  throw new Error(`${file}: not a WebP`);
}

describe("paintings", () => {
  it("each come from a free-to-use file page on Wikimedia Commons", () => {
    for (const artwork of ARTWORKS) {
      expect(artwork.source, artwork.slug).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      // Public domain, CC0, CC BY or CC BY-SA only: never NonCommercial or NoDerivatives.
      expect(artwork.license, artwork.slug).toMatch(/^(Public domain|CC0 1\.0|CC BY(-SA)? [1-4]\.0)$/);
      if (artwork.license !== "Public domain")
        expect(artwork.licenseUrl, artwork.slug).toMatch(/^https:\/\/creativecommons\.org\/(licenses|publicdomain)\//);
      expect(artwork.alt.length, artwork.slug).toBeGreaterThan(20);
    }
  });

  it("each have a 600 and a 1200 px WebP, with height1200 matching the larger", () => {
    for (const artwork of ARTWORKS) {
      for (const width of [600, 1200] as const) {
        const file = publicFile(artSrc(artwork, width));
        expect(existsSync(file), file).toBe(true);
        expect(webpSize(file).width, file).toBe(width);
      }
      expect(webpSize(publicFile(artSrc(artwork, 1200))).height, artwork.slug).toBe(artwork.height1200);
    }
  });

  it("are each named by a use that exists", () => {
    const slugs = new Set(ARTWORKS.map((artwork) => artwork.slug));
    for (const [use, slug] of Object.entries(ART_USES)) expect(slugs.has(slug), use).toBe(true);
  });

  it("are named by each Advent door", () => {
    const slugs = new Set(ARTWORKS.map((artwork) => artwork.slug));
    for (const [day, slug] of Object.entries(ADVENT_ART)) expect(slugs.has(slug), `December ${day}`).toBe(true);
  });

  it("are listed for the service worker: the 600 files of those in use ahead, both sizes of all kept", () => {
    const { ahead, all } = artFiles();
    for (const artwork of ARTWORKS) {
      const used = USED_ART_SLUGS.has(artwork.slug);
      expect(ahead.includes(artSrc(artwork, 600)), artwork.slug).toBe(used);
      expect(ahead, artwork.slug).not.toContain(artSrc(artwork, 1200));
      expect(all, artwork.slug).toContain(artSrc(artwork, 600));
      expect(all, artwork.slug).toContain(artSrc(artwork, 1200));
    }
    for (const slug of [...Object.values(ART_USES), ...Object.values(ADVENT_ART)]) expect(USED_ART_SLUGS.has(slug), slug).toBe(true);
  });
});
