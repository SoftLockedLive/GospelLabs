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
      <Wordmark className="mb-4 flex pr-14 sm:mb-5 lg:hidden" />
      {/* The hour is only known in the browser; the line keeps its height until then. */}
      <p className="kicker min-h-5 text-muted">
        {now && (
          <span className="motion-reveal inline-block">
            {greetingFor(now)}
            {name && `, ${name}`}
            <span aria-hidden className="mx-2">
              ·
            </span>
            <span className="whitespace-nowrap sm:hidden">{formatShortDate(now)}</span>
            <span className="hidden sm:inline">{formatLongDate(now)}</span>
          </span>
        )}
      </p>
      {/* "Search the scriptures" (John 5:39) and come to know Jesus Christ (John 17:3). */}
      <h1 id="dashboard-title" className="text-title mt-1 max-w-xl text-fg">
        Search the scriptures. Know&nbsp;Him.
      </h1>
      {children && <div className="mt-4 sm:mt-6">{children}</div>}
    </section>
  );
}
