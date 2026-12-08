"use client";

import type { ReactNode } from "react";
import { Wordmark } from "@/components/layout/brand";
import { formatLongDate, formatShortDate, greetingFor } from "./time";

interface DashboardHeroProps {
  now: Date | null;
  /** The name to greet (Settings › Profile), if one is set. */
  name?: string;
  /** Today's puzzle (4.5): the first thing under the title. */
  children?: ReactNode;
}

/**
 * The top of Home: the wordmark (phones), a greeting (by name, if one is set) and the date, the title, then
 * today's puzzle, so on a phone the puzzle's Play button is on the first screen.
 */
export function DashboardHero({ now, name, children }: DashboardHeroProps) {
  return (
    <section aria-labelledby="dashboard-title" className="flex min-w-0 flex-col">
      <Wordmark className="mb-5 flex pr-14 lg:hidden" />
      {/* The top line of a notebook page: the greeting written on it, the date at its right end. The hour is only
          known in the browser; the line keeps its height until then. */}
      <p className="kicker flex min-h-7 items-end justify-between gap-x-4 border-b-[1.5px] border-line pb-1 text-muted">
        {now && (
          <>
            <span className="motion-reveal">
              {greetingFor(now)}
              {name && `, ${name}`}
            </span>
            <span className="motion-reveal whitespace-nowrap">
              <span className="sm:hidden">{formatShortDate(now)}</span>
              <span className="hidden sm:inline">{formatLongDate(now)}</span>
            </span>
          </>
        )}
      </p>
      {/* "Search the scriptures" (John 5:39) and come to know Jesus Christ (John 17:3). */}
      <h1 id="dashboard-title" className="text-title mt-4 max-w-xl text-fg">
        Search the scriptures. Know&nbsp;Him.
      </h1>
      {children && <div className="mt-8 sm:mt-10">{children}</div>}
    </section>
  );
}
