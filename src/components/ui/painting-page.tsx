import type { ReactNode } from "react";
import { Wordmark } from "@/components/layout/brand";
import { artCredit, artFor, artSrc, type ArtUse } from "@/lib/art";

interface PaintingPageProps {
  /** Which painting (src/content/art.json "uses"): a section name or an investigation id. */
  use: ArtUse;
  /** "full" is Home: more of the painting shows. "compact" is for the other main pages. */
  size?: "full" | "compact";
  /** Show the wordmark on the painting (phones; the sidebar has it on large screens). */
  brand?: boolean;
  children: ReactNode;
}

/**
 * "Painting first": the painting fills the top of the page and the page is a sheet of frosted glass that starts
 * part-way down it, with the painting's credit on the painting like a museum label. Styles: the end of
 * globals.css. Use it once, around the whole page, directly inside <main>. Without a painting for `use` the
 * page is a plain page.
 */
export function PaintingPage({ use, size = "compact", brand = false, children }: PaintingPageProps) {
  const artwork = artFor(use);
  if (!artwork) return <>{children}</>;
  return (
    <div className="painting-page" data-size={size}>
      <figure data-painting-cover className="painting-cover">
        {/* eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer */}
        <img
          src={artSrc(artwork, 600)}
          srcSet={`${artSrc(artwork, 600)} 600w, ${artSrc(artwork, 1200)} 1200w`}
          sizes="(min-width: 64rem) calc(100vw - 16rem), 100vw"
          alt={artwork.alt}
          fetchPriority="high"
          decoding="async"
          style={{ objectPosition: artwork.focus.wide }}
        />
        <figcaption>
          <span>{artCredit(artwork)}</span>
        </figcaption>
      </figure>
      {brand && (
        <span className="painting-brand glass-bar">
          <Wordmark />
        </span>
      )}
      <div className="painting-sheet">{children}</div>
    </div>
  );
}
