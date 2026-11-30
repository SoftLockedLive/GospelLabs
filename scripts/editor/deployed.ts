/**
 * What's live: which build the public app is running, and which content items differ from it.
 *
 * The app's /version.json names the release and, from 4.5, the git `commit` it was built from (next.config.ts).
 * The editor fetches it on the server (the page's CSP allows only same-origin requests), finds that commit in
 * this repository's history, and compares every item as it is now (the working tree, so local unsaved-to-git
 * edits count) with the same item at that commit. An item is live when it is unchanged since then.
 *
 * Git runs through git.ts (execFile, never a shell); the live commit only reaches git after it is checked to be
 * a plain hex hash in HEAD's history.
 */
import { commitInHistory, fileAt, filesAt, filesChangedSince } from "./git";
import { CONTENT_TYPES, isDirType } from "./registry";
import { itemHash, listItems, type ItemSummary } from "./store";

export const DEFAULT_LIVE_URL = "https://gospellabs.softlockedlive.com/version.json";

/** Where content lives; only these paths are compared. */
const CONTENT_PATHS = ["src/content", "src/data"];

export type Fetcher = (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface LiveBuild {
  release: string | null;
  /** The commit as /version.json gives it (short hash), or null when it gives none (builds before 4.5). */
  commit: string | null;
}

export interface LiveReport {
  /** The URL checked. */
  url: string;
  /** What the live site says, or null when it couldn't be read. */
  live: LiveBuild | null;
  /** Why the live build couldn't be read or placed, in a few words; null when `known`. */
  problem: string | null;
  /** True when the live commit is in this repository's history, so every item could be compared. */
  known: boolean;
  /** Items ("type/id") that differ from the live commit. Empty unless `known`. */
  notLive: string[];
}

const text = (value: unknown, max: number) => (typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null);

/** Reads the live /version.json. Never throws: a failure is reported as `problem`. */
export async function fetchLiveBuild(url: string, fetcher: Fetcher): Promise<{ live: LiveBuild | null; problem: string | null }> {
  try {
    const response = await fetcher(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, { signal: AbortSignal.timeout(8_000), headers: { Accept: "application/json" } });
    if (!response.ok) return { live: null, problem: `the live site answered ${response.status}` };
    const data = (await response.json()) as Record<string, unknown> | null;
    if (!data || typeof data !== "object" || typeof data.version !== "string") return { live: null, problem: "the live site's version.json has no version" };
    const commit = text(data.commit, 64);
    return { live: { release: text(data.release, 20), commit: commit && /^[0-9a-f]{4,40}$/i.test(commit) ? commit.toLowerCase() : null }, problem: null };
  } catch (error) {
    return { live: null, problem: `couldn't reach the live site (${error instanceof Error ? error.message : String(error)})` };
  }
}

/**
 * The items (as `listItems` returns them) that differ from `commit`: the item's JSON at that commit, found the
 * same way the editor finds it now, against its current fingerprint. An item that didn't exist then isn't live.
 */
export async function itemsChangedSince(root: string, commit: string, items: ItemSummary[]): Promise<string[]> {
  const changed = await filesChangedSince(root, commit, CONTENT_PATHS);
  const existed = await filesAt(root, commit, CONTENT_PATHS);
  const types = new Map(CONTENT_TYPES.map((type) => [type.id, type]));
  /** Fingerprints by item id, per file at the live commit (read once each). */
  const then = new Map<string, Promise<Map<string, string>>>();
  const fingerprintsAt = (file: string, typeId: string) => {
    if (!then.has(file)) {
      then.set(
        file,
        fileAt(root, commit, file).then((source) => {
          const byId = new Map<string, string>();
          if (source == null) return byId;
          let data: unknown;
          try {
            data = JSON.parse(source);
          } catch {
            return byId;
          }
          const type = types.get(typeId);
          if (!type) return byId;
          const list = isDirType(type) ? [data] : (data as Record<string, unknown> | null)?.[type.itemsKey];
          if (!Array.isArray(list)) return byId;
          for (const item of list) {
            const id = (item as { id?: unknown } | null)?.id;
            if (typeof id === "string") byId.set(id, itemHash(item));
          }
          return byId;
        }),
      );
    }
    return then.get(file)!;
  };
  const notLive: string[] = [];
  for (const item of items) {
    const key = `${item.type}/${item.id}`;
    if (!existed.has(item.file)) notLive.push(key);
    else if (changed.has(item.file) && (await fingerprintsAt(item.file, item.type)).get(item.id) !== item.hash) notLive.push(key);
  }
  return notLive;
}

/** The whole report for the page header and the badges. */
export async function liveReport(root: string, url: string, fetcher: Fetcher): Promise<LiveReport> {
  const { live, problem } = await fetchLiveBuild(url, fetcher);
  const unknown = (why: string): LiveReport => ({ url, live, problem: why, known: false, notLive: [] });
  if (!live) return unknown(problem ?? "the live build couldn't be read");
  if (!live.commit) return unknown("the live build doesn't say which commit it was built from (deployed before 4.5)");
  let full: string | null;
  try {
    full = await commitInHistory(root, live.commit);
  } catch {
    full = null;
  }
  if (!full) return unknown(`commit ${live.commit} isn't in this repository's history`);
  try {
    return { url, live, problem: null, known: true, notLive: await itemsChangedSince(root, full, await listItems(root)) };
  } catch (error) {
    return unknown(`couldn't compare with commit ${live.commit} (${error instanceof Error ? error.message : String(error)})`);
  }
}
