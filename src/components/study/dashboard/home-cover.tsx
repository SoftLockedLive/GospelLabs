import type { ReactNode } from "react";
import { artCredit, artFor, artSrc } from "@/lib/art";

/**
 * Home's "painting first" look: the Home painting fills the top of the page and the page itself is a sheet of
 * frosted glass that slides up over it. The painting's credit sits on it, like a museum label.
 * Without a painting for "home" the sheet is a plain page.
 */
export function HomeCover({ children }: { children: ReactNode }) {
  const artwork = artFor("home");
  if (!artwork) return <>{children}</>;
  return (
    <>
      <figure data-home-cover className="home-cover">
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
        <figcaption>{artCredit(artwork)}</figcaption>
      </figure>
      <div className="home-sheet">{children}</div>
    </>
  );
}
