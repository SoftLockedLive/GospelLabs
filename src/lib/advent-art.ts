/**
 * The painting behind each Advent door (4.5), by day: an open door shows it, so the calendar fills with art as
 * December goes on. Chosen by the Advent arc's theme for that day (prophets, then Zacharias and Elisabeth, Mary,
 * Joseph, the shepherds, Bethlehem), not by the puzzle, so a puzzle moved to another day never needs a change
 * here. Reuse is fine. Every painting is public domain and credited in art.json and Settings › About.
 *
 * The choices live in src/content/art.json `uses` as `advent:1` … `advent:25` (the content editor picks them).
 */
import { ARTWORKS, ART_USES, artSrc, type Artwork } from "./art";

/** The days with a door: December 1 to 25. */
export const ADVENT_DOOR_DAYS: readonly number[] = Array.from({ length: 25 }, (_, index) => index + 1);

/** A door's key in art.json's `uses`. */
export const adventArtUse = (day: number): string => `advent:${day}`;

/** Each door's painting slug, by day, as art.json has it (a day with no entry is left out). */
export const ADVENT_ART: Readonly<Record<number, string>> = Object.fromEntries(
  ADVENT_DOOR_DAYS.flatMap((day) => {
    const slug = Object.hasOwn(ART_USES, adventArtUse(day)) ? ART_USES[adventArtUse(day)] : undefined;
    return slug ? [[day, slug]] : [];
  }),
);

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
