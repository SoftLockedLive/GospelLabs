/**
 * The painting behind each Advent door (4.5), by day: an open door shows it, so the calendar fills with art as
 * December goes on. Chosen by the Advent arc's theme for that day (prophets, then Zacharias and Elisabeth, Mary,
 * Joseph, the shepherds, Bethlehem), not by the puzzle, so a puzzle moved to another day never needs a change
 * here. Reuse is fine. Every painting is public domain and credited in art.json and Settings › About.
 */
import { ARTWORKS, artSrc, type Artwork } from "./art";

export const ADVENT_ART: Readonly<Record<number, string>> = {
  1: "michelangelo-isaiah",
  2: "bloch-consolator",
  3: "giorgione-adoration-shepherds",
  4: "burne-jones-star-of-bethlehem",
  5: "david-adoration-kings",
  6: "plockhorst-good-shepherd",
  7: "tissot-baptism",
  8: "tanner-annunciation",
  9: "flinck-angels-shepherds",
  10: "bouguereau-song-of-angels",
  11: "hunt-finding-in-temple",
  12: "bloch-christ-and-child",
  13: "raphael-sistine-madonna",
  14: "raphael-madonna-meadow",
  15: "raphael-sistine-madonna",
  16: "bloch-christ-and-child",
  17: "tissot-heals-the-lame",
  18: "burne-jones-star-of-bethlehem",
  19: "bloch-little-children",
  20: "murillo-holy-family-bird",
  21: "bloch-consolator",
  22: "flinck-angels-shepherds",
  23: "burne-jones-star-of-bethlehem",
  24: "honthorst-adoration-shepherds",
  25: "correggio-holy-night",
};

/** What a door needs to show its painting: the small file, and where to crop a square. */
export interface DoorArt {
  src: string;
  /** CSS object-position for a square crop. */
  position: string;
}

const bySlug = new Map(ARTWORKS.map((artwork) => [artwork.slug, artwork]));

export const adventArtwork = (day: number): Artwork | undefined => bySlug.get(ADVENT_ART[day] ?? "");

/** Each day's painting, for the page to pass to the calendar. A day without one shows a plain door. */
export function adventDoorArt(): Record<number, DoorArt> {
  return Object.fromEntries(
    Object.keys(ADVENT_ART).flatMap((key) => {
      const artwork = adventArtwork(Number(key));
      return artwork ? [[Number(key), { src: artSrc(artwork, 600), position: artwork.focus.standard }]] : [];
    }),
  );
}
