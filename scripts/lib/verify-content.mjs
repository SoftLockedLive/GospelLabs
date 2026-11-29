/**
 * Word-for-word checks of Gospel Labs 2.0 study content against the original sources, shared by
 * `npm run verify:study` (scripts/verify-study-content.mjs) and the local content editor
 * (scripts/editor/), which checks one item before saving it. Used only by developer scripts; never by the app.
 */
import { containsQuotation, quotationFinder, loadChurchPage, locate, normalize, pageText, paragraphRange, paragraphText } from "./sources.mjs";

export { containsQuotation, quotationFinder };

/**
 * Checks one source against its original: the link opens the intended page, a scripture label matches
 * the page and its highlighted verses, every verse matches word for word, and an excerpt appears verbatim.
 * Returns the problem, or null. Sources on other hosts can't be checked; they're added to `manual`.
 */
export async function verifySource(source, manual = []) {
  const { url, host, uri, lang, highlight } = locate(source.url);
  if (host === "www.churchofjesuschrist.org") {
    if (!url.pathname.startsWith("/study/")) return "Church links must start with /study/";
    const page = await loadChurchPage(uri, lang);
    const canonical = page?.meta?.canonicalUrl?.split("?")[0];
    if (canonical !== uri) return `page not found (service resolved to ${canonical ?? "nothing"})`;

    const scripture = /^(.+ \d+):(\d+)(?:–(\d+))?$/.exec(source.label);
    if (source.kind === "scripture" && scripture) {
      const [, chapter, first, last] = scripture;
      const title = String(page.meta.title).replace(/\s+/g, " ");
      if (title !== chapter) return `label says "${chapter}" but page is "${title}"`;
      const expected = last ? `p${first}-p${last}` : `p${first}`;
      if (highlight !== expected) return `label verses need id=${expected}, URL has id=${highlight ?? "(none)"}`;
    }
    if (highlight) {
      const ids = paragraphRange(highlight);
      if (!ids) return `unrecognized paragraph id "${highlight}"`;
      const missing = ids.filter((id) => paragraphText(page, id) === null);
      if (missing.length) return `paragraphs not on page: ${missing.join(", ")}`;
      if (url.hash && url.hash !== `#${ids[0]}`) return `anchor should be #${ids[0]}`;
    }
    for (const verse of source.verses ?? []) {
      const original = paragraphText(page, `p${verse.number}`);
      if (original === null) return `verse ${verse.number} isn't on the page`;
      if (normalize(original) !== normalize(verse.text)) return `verse ${verse.number} differs from the original:\n        original: ${original}`;
    }
    if (source.verses && highlight) {
      const ids = new Set(paragraphRange(highlight));
      const outside = source.verses.filter((verse) => !ids.has(`p${verse.number}`));
      if (outside.length) return `verses ${outside.map((v) => v.number).join(", ")} are outside the linked range`;
    }
  } else if (host === "speeches.byu.edu") {
    await pageText(source.url); // must load
  } else {
    // Other hosts (e.g. the Church's abuse-help site, which renders in the browser): the link must open,
    // but its content can't be checked, so excerpts aren't allowed and it's listed for manual review.
    if (source.excerpt) return "excerpts can only be verified from Church content or BYU Speeches";
    const response = await fetch(source.url, { headers: { "User-Agent": "GospelLabs-reference-check" }, redirect: "follow" });
    if (!response.ok) return `link answered HTTP ${response.status}`;
    manual.push(`${source.id}: ${source.url} (link opens: HTTP ${response.status}; content not checked automatically)`);
    return null;
  }
  if (source.excerpt) {
    const text = await pageText(source.url);
    if (!containsQuotation(text, source.excerpt)) return `excerpt not found in the source: “${source.excerpt}”`;
  }
  return null;
}

/** Every string in a content object that could contain a quotation (not verse text, excerpts, URLs, or learner questions). */
export function texts(value, path = []) {
  if (typeof value === "string") return [{ path: path.join("."), text: value }];
  if (Array.isArray(value)) return value.flatMap((item, i) => texts(item, [...path, i]));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, inner]) =>
      ["verses", "excerpt", "url", "sources"].includes(key) ? [] : texts(inner, [...path, key]),
    );
  }
  return [];
}

/** Every quotation (text inside curly double quotes “…”) in a content object, with where it is. */
export function quotationsIn(value) {
  const quotations = [];
  for (const { path, text } of texts(value)) {
    for (const match of text.matchAll(/“([^”]+)”/g)) quotations.push({ path, quotation: match[1] });
  }
  return quotations;
}

/** The text a quotation may come from: the source's verses and excerpt, plus (online) the original page. */
export async function sourceText(source, { offline = false } = {}) {
  const parts = [];
  if (source.verses) parts.push(...source.verses.map((verse) => verse.text));
  if (source.excerpt) parts.push(source.excerpt);
  if (!offline) {
    const { host, uri, lang, highlight } = locate(source.url);
    if (host === "www.churchofjesuschrist.org" && source.kind === "scripture" && highlight) {
      const page = await loadChurchPage(uri, lang);
      for (const id of paragraphRange(highlight) ?? []) parts.push(paragraphText(page, id) ?? "");
    } else if (host === "www.churchofjesuschrist.org" || host === "speeches.byu.edu") {
      parts.push(await pageText(source.url));
    }
  }
  return parts.join("\n");
}
