/**
 * A source as the learner sees it: citation, provenance badge, optional verse
 * text or excerpt, and a link to the original. Used everywhere sources appear
 * (investigation evidence, Explorer, Character of Christ, Connect, Notebook).
 */
import { ChevronDown, ExternalLink } from "lucide-react";
import type { Source } from "@/domain/study/content-schema";
import { cn } from "@/lib/cn";
import { SourceKindBadge } from "./provenance";

export function sourceHostLabel(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "churchofjesuschrist.org") return "ChurchofJesusChrist.org";
    if (host === "speeches.byu.edu") return "BYU Speeches";
    return host;
  } catch {
    return "the original";
  }
}

/** Opens the original source in a new tab, sending no referrer. */
export function SourceLink({ source, className, children }: { source: Pick<Source, "url" | "label">; className?: string; children?: React.ReactNode }) {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex min-h-11 w-fit max-w-full items-center gap-1.5 rounded-md text-sm [overflow-wrap:anywhere] text-accent hover:text-accent-strong hover:underline sm:min-h-0 sm:py-1",
        className,
      )}
    >
      {children ?? <>Read on {sourceHostLabel(source.url)}</>}
      <ExternalLink aria-hidden className="size-3.5" />
      <span className="sr-only">{children ? "(opens in a new tab)" : `(opens ${source.label} in a new tab)`}</span>
    </a>
  );
}

/**
 * Verse text with verse numbers. Text is shown exactly as in the source. "lg" suits quiet reading (Connect with
 * Christ). `highlight` marks verses like a highlighter (a hint that names them opened them).
 */
export function VerseText({
  source,
  className,
  size = "md",
  highlight,
}: {
  source: Source;
  className?: string;
  size?: "md" | "lg";
  highlight?: readonly number[];
}) {
  if (!source.verses?.length) return null;
  return (
    <div
      className={cn(
        // max-w-[34em]: the same ~70-character reading measure as prose-scripture.
        "flex max-w-[34em] flex-col font-serif text-fg",
        size === "lg" ? "gap-3 text-[1.0625rem] leading-[1.8] sm:text-lg" : "gap-2 text-[0.975rem] leading-relaxed",
        className,
      )}
    >
      {source.verses.map((verse) => (
        <p key={verse.number} data-verse={verse.number} tabIndex={highlight?.includes(verse.number) ? -1 : undefined} className="rounded-sm">
          <b className="mr-1.5 text-[0.85em] font-bold">{verse.number}</b>
          {highlight?.includes(verse.number) ? (
            <mark className="bg-highlight text-highlight-fg underline decoration-highlight-line decoration-2 underline-offset-4 [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
              {verse.text}
            </mark>
          ) : (
            verse.text
          )}
        </p>
      ))}
    </div>
  );
}

/** Comparable text: lowercase, straight quotes, no punctuation runs. */
const comparable = (text: string) =>
  text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”"]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The line under a source's label: its title, author, and publication, leaving
 * out whatever the label already says (a label like `David A. Bednar, “The
 * Spirit of Revelation”` names both), so nothing reads twice.
 */
export function sourceDetails(source: Pick<Source, "label" | "title" | "author" | "publication">): string {
  const label = comparable(source.label);
  const said = (text: string) => label.includes(comparable(text));
  const author = source.author?.replace(/^(Elder|President|Sister|Bishop|Brother)\s+/, "");
  return [
    source.title && !said(source.title) ? source.title : null,
    source.author && !(author && said(author)) ? source.author : null,
    source.publication,
  ]
    .filter(Boolean)
    .join(" · ");
}

interface SourceCardProps {
  source: Source;
  /** Show verse text / excerpt (default true). */
  showText?: boolean;
  /** Tuck verse text / excerpt behind a "Read" disclosure, for pages that list many sources. */
  collapsibleText?: boolean;
  className?: string;
  headingLevel?: "h3" | "h4";
  /** Verses to mark like a highlighter. */
  highlight?: readonly number[];
  /**
   * For a source inside another box (a disclosure, the sacred panel): no box of its own, just a
   * hairline above it, so there is never a card inside a card. Pass the hairline colour in className.
   */
  flat?: boolean;
}

export function SourceCard({ source, showText = true, collapsibleText = false, className, headingLevel: Heading = "h3", highlight, flat = false }: SourceCardProps) {
  const text = showText ? <SourceText source={source} highlight={highlight} /> : null;
  return (
    <article data-source={source.id} className={cn(flat ? "border-t pt-4" : "rounded-xl border border-line bg-surface p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Heading className="text-sm font-semibold text-fg">{source.label}</Heading>
          {sourceDetails(source) && <p className="mt-0.5 text-xs text-muted">{sourceDetails(source)}</p>}
        </div>
        <SourceKindBadge kind={source.kind} />
      </div>
      {text &&
        (collapsibleText && (source.verses || source.excerpt) ? (
          // Native <details>: keyboard and screen-reader friendly, and works without JavaScript.
          <details className="group mt-3">
            <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium text-fg hover:text-accent sm:min-h-0 sm:py-1 [&::-webkit-details-marker]:hidden">
              <ChevronDown aria-hidden className="size-4 text-subtle transition-transform group-open:rotate-180" />
              {source.verses ? `Read the ${source.verses.length === 1 ? "verse" : `${source.verses.length} verses`}` : "Read the excerpt"}
            </summary>
            <div className="mt-1">{text}</div>
          </details>
        ) : (
          <div className="mt-3">{text}</div>
        ))}
      <SourceLink source={source} className="mt-2" />
    </article>
  );
}

/** Verse text, else a verbatim excerpt, else a neutral summary. */
function SourceText({ source, highlight }: { source: Source; highlight?: readonly number[] }) {
  if (source.verses) return <VerseText source={source} highlight={highlight} />;
  if (source.excerpt) {
    return (
      <blockquote className="border-l-2 border-line-strong pl-3 font-serif text-[0.975rem] leading-relaxed text-fg">
        “{source.excerpt}”
      </blockquote>
    );
  }
  if (source.summary) return <p className="text-sm leading-relaxed text-muted">{source.summary}</p>;
  return null;
}
