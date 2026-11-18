"use client";

/**
 * Text that names its sources: where a host can show them (a study step, whose passage and other sources are
 * on the page), each reference in a hint or a wrong-answer note becomes a link that opens that verse, marked.
 * Elsewhere the text is shown as it is. The words never change; only what they already name is linked.
 */
import { createContext, Fragment, useContext, useMemo } from "react";
import type { Source } from "@/domain/study/content-schema";
import { citeSegments, type Cite } from "@/domain/study/references";

export interface VerseLinksValue {
  /** The sources the host can open. */
  sources: readonly Source[];
  show: (cite: Cite) => void;
}

export const VerseLinks = createContext<VerseLinksValue | null>(null);

export function CitedText({ text }: { text: string }) {
  const links = useContext(VerseLinks);
  const segments = useMemo(() => (links ? citeSegments(text, links.sources) : null), [links, text]);
  if (!links || !segments) return text;
  return segments.map((segment, index) =>
    segment.cite ? (
      <button
        key={index}
        type="button"
        aria-label={`Show ${segment.text}`}
        onClick={() => links.show(segment.cite!)}
        className="rounded-sm font-semibold text-accent underline decoration-1 underline-offset-2 hover:text-accent-strong"
      >
        {segment.text}
      </button>
    ) : (
      <Fragment key={index}>{segment.text}</Fragment>
    ),
  );
}
