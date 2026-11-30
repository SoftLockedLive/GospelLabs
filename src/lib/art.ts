/**
 * Paintings of the Savior (and a few photos of places) used as covers: on the
 * home page, investigation pages, and the study tools. Every work is free to
 * use: public domain, CC0, or CC BY / CC BY-SA, which require the credit and a
 * link to the license (Settings › About lists them). All come from Wikimedia
 * Commons, with credits copied from each file's page. Never add Church-owned,
 * NonCommercial/NoDerivatives, or other copyrighted art, or AI images of Christ.
 *
 * Images live in public/art/ as <slug>-600.webp and <slug>-1200.webp.
 */
import ART_DATA from "@/content/art.json";

export interface Artwork {
  slug: string;
  title: string;
  artist: string;
  /** As the Commons page gives it, e.g. "1886" or "c. 1668". */
  year?: string;
  institution?: string;
  /** The Wikimedia Commons file page the image came from. */
  source: string;
  /** "Public domain", "CC0 1.0", "CC BY 4.0", "CC BY-SA 4.0"…, as the Commons page gives it. */
  license: string;
  /** The license deed, for anything that isn't plain public domain (CC BY/BY-SA require linking it). */
  licenseUrl?: string;
  /** What the painting shows, for screen readers. */
  alt: string;
  /** CSS object-position values that keep the subject in view in a wide (16:9) and a 4:3 crop. */
  focus: { wide: string; standard: string };
  /** Pixel size of the 1200-wide file, so the browser can reserve its space. */
  height1200: number;
}

/** Where each painting is used: an investigation id, or one of the study tools. */
export type ArtUse = string;

interface ArtFile {
  note?: string;
  artworks: Artwork[];
  /** Investigation id, section name, `connect:<session id>`, or `advent:<day>` (src/lib/advent-art.ts) → artwork slug. */
  uses: Record<ArtUse, string>;
}

const data = ART_DATA as ArtFile;
const BY_SLUG = new Map(data.artworks.map((artwork) => [artwork.slug, artwork]));

export const ARTWORKS: readonly Artwork[] = data.artworks;

/** The painting for an investigation id or a section ("connect", "character", "explorer", "journal", "home"). */
export function artFor(use: ArtUse): Artwork | undefined {
  const slug = data.uses[use];
  return slug ? BY_SLUG.get(slug) : undefined;
}

/** The painting paired with a Connect with Christ moment, where one fits: `connect:<session id>` in art.json. */
export const connectArtUse = (sessionId: string): ArtUse => `connect:${sessionId}`;

/** Every use art.json names, for checks. */
export const ART_USES: Readonly<Record<ArtUse, string>> = data.uses;

export const artSrc = (artwork: Artwork, width: 600 | 1200) => `/art/${artwork.slug}-${width}.webp`;

/** "The Sermon on the Mount, Carl Bloch, 1877": the line under a painting, like a museum label. */
export const artCredit = (artwork: Artwork) => {
  const line = [artwork.title, artwork.artist, artwork.year].filter(Boolean).join(", ");
  // CC works name their license on the label too; the deed link is in Settings › About.
  return artwork.licenseUrl ? `${line} · ${artwork.license}` : line;
};
