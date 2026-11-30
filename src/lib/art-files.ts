/**
 * The painting files the service worker keeps (public/sw.js reads them from /art-files.json). art.json holds a
 * larger library than the app shows (the editor picks from it), so only paintings in use are downloaded ahead.
 */
import { ADVENT_ART } from "./advent-art";
import { ARTWORKS, ART_USES, artSrc } from "./art";

/** Slugs of the paintings the app shows: every `uses` entry in art.json and every Advent door. */
export const USED_ART_SLUGS: ReadonlySet<string> = new Set([...Object.values(ART_USES), ...Object.values(ADVENT_ART)]);

/**
 * `ahead` is the 600 file of every painting in use, downloaded when the app is installed, so a painting shows
 * offline wherever it's used; `all` is both sizes of every painting in art.json, and anything in the worker's
 * painting cache that isn't listed is removed. A 1200 file is cached the first time it's shown, and offline the
 * 600 file stands in for it.
 */
export function artFiles(): { ahead: string[]; all: string[] } {
  const used = ARTWORKS.filter((artwork) => USED_ART_SLUGS.has(artwork.slug));
  const ahead = used.map((artwork) => artSrc(artwork, 600));
  return { ahead, all: ARTWORKS.flatMap((artwork) => [artSrc(artwork, 600), artSrc(artwork, 1200)]) };
}
