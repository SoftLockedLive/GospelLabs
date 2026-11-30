/**
 * Paintings in the editor: which painting each item shows, chosen from the ones in src/content/art.json.
 *
 * The app looks a painting up by a key in art.json's `uses` (src/lib/art.ts): an investigation's id,
 * `connect:<session id>` for a Connect moment, a section name (home, connect, character, explorer, journal), or
 * `advent:<day>` for the Advent door of December <day> (1 to 25; src/lib/advent-art.ts).
 * A save sets or removes one `uses` entry, through the same queue as item saves, refusing a painting or an item
 * that doesn't exist and a file that changed since it was read, and writes only the changed characters
 * (json-text.ts). The artworks themselves are never edited here.
 *
 * The images are served read-only from public/art: only `<slug>-600.webp` and `<slug>-1200.webp`, regular files.
 *
 * Marker for the build check: GL-CONTENT-EDITOR
 */
import { createHash } from "node:crypto";
import { lstat, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { removeObjectKey, setObjectString } from "./json-text";
import { CONTENT_TYPES, contentType } from "./registry";
import { getItem, inSaveQueue, listItems } from "./store";

export const ART_FILE = "src/content/art.json";
export const ART_DIR = "public/art";
/** The only file names the image route serves. */
export const ART_IMAGE_NAME = /^[a-z0-9-]+-(?:600|1200)\.webp$/;

/** The sections art.json names (src/lib/art.ts, artFor): always a painting, so they have no "Default". */
export const ART_SECTIONS: readonly { id: string; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "connect", label: "Connect with Christ (section, and Home's card when a moment has none)" },
  { id: "character", label: "Character (section)" },
  { id: "explorer", label: "Scripture Explorer (section, and puzzle and case-file cards)" },
  { id: "journal", label: "Journal (section)" },
];

/** The Advent doors: December 1 to 25, each always with a painting (no "Default"). */
export const ADVENT_DAYS: readonly number[] = Array.from({ length: 25 }, (_, index) => index + 1);
const ADVENT_DAY = /^(?:[1-9]|1\d|2[0-5])$/;
const adventTarget = (day: number): ArtTarget => ({ use: `advent:${day}`, type: "advent", id: String(day), title: `December ${day}`, typeLabel: "Advent doors", fallback: null });

export interface ArtworkSummary {
  slug: string;
  title: string;
  artist: string;
  year: string | null;
}

/** Something that can show a painting: an item with its own (investigations, Connect moments) or a section. */
export interface ArtTarget {
  /** Its key in art.json's `uses`. */
  use: string;
  /** A content type id, "section", or "advent" (id = the day). */
  type: string;
  id: string;
  title: string;
  typeLabel: string;
  /** What the app shows without a `uses` entry; null for sections, which always have one. */
  fallback: string | null;
}

export interface ArtState {
  file: string;
  /** Fingerprint of art.json as read; a save sends it back so it never overwrites a newer edit. */
  hash: string;
  artworks: ArtworkSummary[];
  uses: Record<string, string>;
  targets: ArtTarget[];
}

export interface ArtUseRequest {
  /** A content type with paintings (registry.ts `art`), "section", or "advent" (id "1" to "25"). */
  type: string;
  id: string;
  /** The painting, or null for the default (no `uses` entry). */
  slug: string | null;
  /** ArtState.hash when the picker opened. */
  hash: string;
}

export type ArtSaveResult = { ok: true; written: boolean; target: ArtTarget; slug: string | null; art: ArtState } | { ok: false; errors: string[] };

const textHash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);

interface ArtFile {
  artworks: { slug: string; title: string; artist: string; year?: string }[];
  uses: Record<string, string>;
}

async function readArtFile(root: string): Promise<{ text: string; data: ArtFile }> {
  const text = await readFile(path.join(root, ART_FILE), "utf8");
  const data = JSON.parse(text) as ArtFile;
  if (!Array.isArray(data.artworks) || !data.uses || typeof data.uses !== "object" || Array.isArray(data.uses)) throw new Error(`${ART_FILE} has no "artworks" list or "uses" map`);
  return { text, data };
}

async function artTargets(root: string): Promise<ArtTarget[]> {
  const items = await listItems(root);
  const targets: ArtTarget[] = [];
  for (const type of CONTENT_TYPES) {
    if (!type.art) continue;
    for (const item of items) if (item.type === type.id) targets.push({ use: type.art.use(item.id), type: type.id, id: item.id, title: item.title, typeLabel: type.label, fallback: type.art.fallback });
  }
  for (const section of ART_SECTIONS) targets.push({ use: section.id, type: "section", id: section.id, title: section.label, typeLabel: "Sections", fallback: null });
  for (const day of ADVENT_DAYS) targets.push(adventTarget(day));
  return targets;
}

function artState(text: string, data: ArtFile, targets: ArtTarget[]): ArtState {
  return {
    file: ART_FILE,
    hash: textHash(text),
    artworks: data.artworks.map(({ slug, title, artist, year }) => ({ slug, title, artist, year: year ?? null })),
    uses: { ...data.uses },
    targets,
  };
}

/** The paintings, where each is used, and everything that can show one. */
export async function readArt(root: string): Promise<ArtState> {
  const { text, data } = await readArtFile(root);
  return artState(text, data, await artTargets(root));
}

/** What a request points at, or null when there's no such item (or it can't have its own painting). */
async function resolveTarget(root: string, request: ArtUseRequest): Promise<ArtTarget | null> {
  if (!request || typeof request !== "object" || typeof request.type !== "string" || typeof request.id !== "string") return null;
  if (request.type === "section") {
    const section = ART_SECTIONS.find((entry) => entry.id === request.id);
    return section ? { use: section.id, type: "section", id: section.id, title: section.label, typeLabel: "Sections", fallback: null } : null;
  }
  if (request.type === "advent") return ADVENT_DAY.test(request.id) ? adventTarget(Number(request.id)) : null;
  const type = contentType(request.type);
  if (!type?.art) return null;
  const item = await getItem(root, type.id, request.id);
  return item ? { use: type.art.use(item.id), type: type.id, id: item.id, title: item.title, typeLabel: type.label, fallback: type.art.fallback } : null;
}

/** Sets (or, with slug null, removes) one `uses` entry in art.json. Writes nothing on any problem. */
export function saveArtUse(root: string, request: ArtUseRequest): Promise<ArtSaveResult> {
  return inSaveQueue(() => saveArtUseNow(root, request));
}

async function saveArtUseNow(root: string, request: ArtUseRequest): Promise<ArtSaveResult> {
  const target = await resolveTarget(root, request);
  if (!target) return { ok: false, errors: [`Nothing called ${String(request?.type)} "${String(request?.id)}" can have its own painting`] };
  const { text, data } = await readArtFile(root);
  if (textHash(text) !== request.hash) {
    return { ok: false, errors: [`${ART_FILE} changed since the paintings were loaded (another save, or an edit in the file). Reload the page and choose again.`] };
  }
  const slug = request.slug;
  if (slug === null) {
    if (target.fallback === null) return { ok: false, errors: [`${target.type === "advent" ? `The Advent door for ${target.title}` : target.title} always shows a painting; choose one instead of the default`] };
  } else if (typeof slug !== "string" || !data.artworks.some((artwork) => artwork.slug === slug)) {
    return { ok: false, errors: [`There's no painting "${String(slug)}" in ${ART_FILE}`] };
  }
  const current = Object.hasOwn(data.uses, target.use) ? data.uses[target.use] : null;
  const targets = () => artTargets(root);
  if (current === slug) return { ok: true, written: false, target, slug, art: artState(text, data, await targets()) };

  let next: string;
  try {
    next = slug === null ? removeObjectKey(text, ["uses"], target.use) : setObjectString(text, ["uses"], target.use, slug);
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)] };
  }
  const file = path.join(root, ART_FILE);
  // Last guard: the file must still be exactly what this save read.
  if ((await readFile(file, "utf8")) !== text) {
    return { ok: false, errors: [`${ART_FILE} changed on disk while this save was being checked. Reload the page and choose again.`] };
  }
  const temporary = `${file}.editor-${process.pid}.tmp`;
  await writeFile(temporary, next, "utf8");
  await rename(temporary, file);
  return { ok: true, written: true, target, slug, art: artState(next, JSON.parse(next) as ArtFile, await targets()) };
}

/** A commit message for a painting save. */
export function artCommitMessage(result: Extract<ArtSaveResult, { ok: true }>, user: string): string {
  const { type, id } = result.target;
  const what = type === "section" ? `section ${id}` : type === "advent" ? `Advent door ${id}` : `${type} ${id}`;
  const subject = result.slug === null ? `Use the default painting for ${what}` : `Set the painting for ${what}: ${result.slug}`;
  return `${subject}\n\nSaved by ${user} in the content editor.`;
}

/**
 * A painting's image file, or null for any name that isn't `<slug>-600.webp` / `<slug>-1200.webp` or isn't a
 * regular file in public/art (a symlink is refused, so nothing outside the folder is served).
 */
export async function readArtImage(root: string, name: string): Promise<Buffer | null> {
  if (!ART_IMAGE_NAME.test(name)) return null;
  const file = path.join(root, ART_DIR, name);
  if (path.dirname(file) !== path.join(root, ART_DIR)) return null;
  const info = await lstat(file).catch(() => null);
  if (!info?.isFile()) return null;
  return readFile(file);
}
