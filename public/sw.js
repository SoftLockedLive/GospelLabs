/*
 * Gospel Labs service worker.
 *
 * Caches the app shell (pages and the static files they need) so the app
 * opens and works offline, including every guided investigation, Scripture
 * Explorer passage, and Character of Christ attribute page. Personal study
 * data (research notebooks, progress, Discovery Cards, the Map) is stored in
 * IndexedDB, not here.
 *
 * Only same-origin GET requests are handled. Requests to other sites, such as
 * ChurchofJesusChrist.org, are never intercepted or cached, so external
 * resources are only available when the device is online. That includes the
 * SoftLocked account server (sign-in and sync): its API is never cached, and
 * any /api/ path is left alone even on this origin.
 *
 * The version comes from the registration URL (/sw.js?v=<build>), so every
 * deployment installs a fresh worker and discards the previous caches, except
 * the paintings: they are in their own cache, kept across deployments,
 * so a deployment never downloads them all again. That cache stays bounded:
 * any file the current build's list (/art-files.json) doesn't name is removed.
 */
const VERSION = new URL(self.location.href).searchParams.get("v") || "unversioned";
const PREFIX = "gospel-labs-";
const PAGES_CACHE = `${PREFIX}pages-${VERSION}`;
const ASSETS_CACHE = `${PREFIX}assets-${VERSION}`;
/** Paintings: not versioned (see above). */
const ART_CACHE = `${PREFIX}art`;
/** This build's painting files: `ahead` (the 600 file of each painting in use) and `all` (both sizes of every painting). */
const ART_LIST = "/art-files.json";
/** How many files install downloads at once, so a first visit's own requests aren't stuck behind them. */
const INSTALL_CONCURRENCY = 6;

/**
 * Pages that make up the app shell. Pages for personal records (research
 * notebooks, Discovery Cards, Map nodes) read their id from the query string
 * in the browser, so one cached page serves them all.
 */
const SHELL_PAGES = [
  "/",
  "/investigate",
  "/explore",
  "/character",
  "/connect",
  "/study",
  "/study/personal",
  "/study/puzzles",
  "/study/cases",
  "/christmas",
  "/daily",
  "/daily/history",
  "/notebook",
  "/map",
  "/questions",
  "/library",
  "/settings",
  "/settings/account",
  "/settings/profile",
  "/settings/appearance",
  "/settings/study",
  "/settings/data",
  "/settings/privacy",
  "/settings/feedback",
  "/settings/about",
  "/investigations/new",
  "/investigations/view",
  "/offline",
];

/**
 * Content detail pages are found in their list page's links and cached too:
 * /questions/<id>, /investigate/<id>, /explore/<id>, /character/<id>, /study/cases/<id> (4.4).
 */
const DETAIL_PAGES = [
  { list: "/questions", prefix: "/questions/" },
  { list: "/investigate", prefix: "/investigate/" },
  { list: "/explore", prefix: "/explore/" },
  { list: "/character", prefix: "/character/" },
  { list: "/study/cases", prefix: "/study/cases/" },
];
const SHELL_FILES = ["/manifest.webmanifest", "/icon.svg", "/apple-icon.png", "/icons/icon-192.png", "/icons/icon-512.png"];
const NETWORK_TIMEOUT_MS = 4000;

/** Pages are cached without their query string: /investigations/view?id=… shares one entry. */
const pageKey = (url) => new URL(url, self.location.origin).pathname;

/**
 * Build files in a page's HTML (/_next/static/…). Paintings aren't read from
 * pages: the 600 file of every painting in use is downloaded from the build's list
 * (/art-files.json), whichever page shows it. Pages also embed URLs in
 * escaped JSON (\"/_next/static/…\"), so a backslash ends a URL too;
 * otherwise it's kept and the request 404s.
 */
function staticAssetsIn(html) {
  const urls = new Set();
  for (const match of html.matchAll(/["'(](\/_next\/static\/[^"')\s\\]+)/g)) urls.add(match[1].replace(/&amp;/g, "&"));
  return [...urls];
}

/** Runs `task` on each item, at most `limit` at a time; never rejects. */
async function inBatches(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = { status: "fulfilled", value: await task(items[index]) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Adds a file to a cache unless it's already there (build files are shared by most pages). */
async function addMissing(cache, url) {
  if (!(await cache.match(url))) await cache.add(url);
}

/** Links in a list page's HTML to its detail pages, e.g. href="/explore/the-prodigal-son". */
function detailPagesIn(html, prefix) {
  const urls = new Set();
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  for (const match of html.matchAll(new RegExp(`href="(${escaped}[a-z0-9-]+)"`, "g"))) urls.add(match[1]);
  return [...urls];
}

async function cachePage(path, pages, assets) {
  const response = await fetch(path, { cache: "reload" });
  if (!response.ok) return "";
  const html = await response.clone().text();
  await pages.put(pageKey(path), response);
  await Promise.allSettled(staticAssetsIn(html).map((asset) => addMissing(assets, asset)));
  return html;
}

/**
 * Downloads the 600 files of the paintings in use that aren't kept yet. The list is also kept in this version's page cache,
 * so activation can remove the files a deployment dropped.
 */
async function cacheArt(pages) {
  const response = await fetch(ART_LIST, { cache: "reload" });
  if (!response.ok) return;
  const list = await response.clone().json();
  await pages.put(ART_LIST, response);
  const art = await caches.open(ART_CACHE);
  await inBatches(list.ahead || [], INSTALL_CONCURRENCY, (file) => addMissing(art, file));
}

/** Removes kept paintings the current build no longer lists. */
async function pruneArt() {
  const listed = await (await caches.open(PAGES_CACHE)).match(ART_LIST);
  if (!listed) return;
  const keep = new Set((await listed.json()).all || []);
  const art = await caches.open(ART_CACHE);
  const stale = (await art.keys()).filter((request) => !keep.has(new URL(request.url).pathname));
  await Promise.all(stale.map((request) => art.delete(request)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const [pages, assets] = await Promise.all([caches.open(PAGES_CACHE), caches.open(ASSETS_CACHE)]);
      // Best effort: anything missed here is cached the first time it's used.
      const results = await inBatches(SHELL_PAGES, INSTALL_CONCURRENCY, (path) => cachePage(path, pages, assets));
      const details = DETAIL_PAGES.flatMap(({ list, prefix }) => {
        const listHtml = results[SHELL_PAGES.indexOf(list)];
        return listHtml && listHtml.status === "fulfilled" ? detailPagesIn(listHtml.value, prefix) : [];
      });
      await inBatches([...new Set(details)], INSTALL_CONCURRENCY, (path) => cachePage(path, pages, assets));
      await Promise.allSettled(SHELL_FILES.map((file) => assets.add(file)));
      await cacheArt(pages).catch(() => undefined);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(PREFIX) && name !== PAGES_CACHE && name !== ASSETS_CACHE && name !== ART_CACHE)
          .map((name) => caches.delete(name)),
      );
      await pruneArt().catch(() => undefined);
      await self.clients.claim();
    })(),
  );
});

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

/** Pages: try the network first so updates appear; fall back to the cached copy offline. */
async function handleNavigation(request) {
  const pages = await caches.open(PAGES_CACHE);
  try {
    const response = await withTimeout(fetch(request), NETWORK_TIMEOUT_MS);
    if (response.ok && response.type === "basic") await pages.put(pageKey(request.url), response.clone());
    return response;
  } catch {
    const cached = (await pages.match(pageKey(request.url))) || (await pages.match("/offline"));
    return (
      cached ||
      new Response("You're offline, and this page isn't available offline yet.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    );
  }
}

/** Build assets have content hashes in their names, so a cached copy is always correct. */
async function handleImmutableAsset(request) {
  const assets = await caches.open(ASSETS_CACHE);
  const cached = await assets.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await assets.put(request, response.clone());
  return response;
}

/**
 * Paintings: from the kept copy, refreshed in the background; otherwise from the network, and kept. Offline,
 * a 1200 file that was never shown falls back to the same painting's 600 file, which install downloaded.
 */
async function handleArt(request) {
  const art = await caches.open(ART_CACHE);
  const path = new URL(request.url).pathname;
  const cached = await art.match(path);
  const refresh = fetch(request).then(async (response) => {
    if (response.ok && response.type === "basic") await art.put(path, response.clone());
    return response;
  });
  if (cached) {
    refresh.catch(() => undefined);
    return cached;
  }
  // A 1200 file that can't be had (offline, or a server error) falls back to the 600 one; with no fallback, the
  // network's own answer (a 404, say) is passed on, and only a failed request with nothing to offer is an error.
  const smaller = () => (path.endsWith("-1200.webp") ? art.match(path.replace(/-1200\.webp$/, "-600.webp")) : Promise.resolve(undefined));
  let response;
  try {
    response = await refresh;
  } catch (error) {
    const fallback = await smaller();
    if (fallback) return fallback;
    throw error;
  }
  if (response.ok) return response;
  return (await smaller()) || response;
}

/** Icons and the manifest: serve from cache, refresh in the background. */
async function handleStaticFile(request) {
  const assets = await caches.open(ASSETS_CACHE);
  const cached = await assets.match(request);
  const refresh = fetch(request)
    .then(async (response) => {
      if (response.ok) await assets.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || refresh;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never touch other sites (the account server included)
  if (url.pathname.startsWith("/api/")) return; // account API calls: never cached

  // The deployed build's identifier must always come from the server, never a cache.
  if (url.pathname === "/version.json") return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleImmutableAsset(request));
  } else if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) {
    // Client-side navigation data: network only. When offline, Next.js falls
    // back to a full page load, which is served from the page cache above.
    return;
  } else if (url.pathname.startsWith("/art/")) {
    event.respondWith(handleArt(request));
  } else if (SHELL_FILES.includes(url.pathname) || url.pathname.startsWith("/icons/")) {
    event.respondWith(handleStaticFile(request));
  }
});
