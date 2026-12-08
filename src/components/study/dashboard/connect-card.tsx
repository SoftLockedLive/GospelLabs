"use client";

import Link from "next/link";
import { ArtImage } from "@/components/ui/art-image";
import { CONNECT_FORMAT_DESCRIPTIONS, CONNECT_FORMAT_LABELS } from "@/domain/study/content-schema";
import { formatForDay } from "@/domain/study/connect";
import { lastOpenedBySession, sessionForToday } from "@/domain/study/connect-helpers";
import type { Exploration } from "@/domain/study/user-data";
import { artFor, connectArtUse } from "@/lib/art";
import { cn } from "@/lib/cn";
import { connectHref } from "@/lib/routes";
import type { ConnectSessionSummary } from "./types";

/**
 * Today's Connect with Christ moment: the one /connect opens (the moment
 * opened earlier today, or else the one opened least recently in today's
 * format), with its painting where one fits. The date is only known in the
 * browser, so the moment appears once the page is running. A row at every size (4.5), since on Home it sits
 * between today's puzzle and the current study.
 */
export function ConnectCard({
  sessions,
  explorations,
  now,
  headingLevel: Heading = "h3",
  hero = false,
  className,
}: {
  sessions: readonly ConnectSessionSummary[];
  /** Connect with Christ explorations, for "least recently opened first". */
  explorations: readonly Exploration[];
  now: Date | null;
  /** h2 when the card stands on its own on Home. */
  headingLevel?: "h2" | "h3";
  /** Home from xl: one of today's two cards beside the puzzle, about as tall as it, with a bigger painting and title. */
  hero?: boolean;
  className?: string;
}) {
  const format = now ? formatForDay(now) : null;
  const lastOpened = lastOpenedBySession(explorations);
  const session = now ? sessionForToday(sessions, { date: now, lastOpened }) : undefined;
  const art = session && artFor(connectArtUse(session.id)) ? connectArtUse(session.id) : "connect";

  return (
    // A painting taped onto the page beside today's moment (2026-12-07): no box; the print is set a little turned
    // with a strip of tape over its top edge, and the words sit on the page's ruled line.
    <article
      className={cn(
        "group relative flex items-start gap-5 rounded-sm py-2 text-fg has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-accent",
        hero && "xl:gap-6",
        className,
      )}
    >
      <div className={cn("tape relative mt-2 shrink-0 rotate-2 border-4 border-white bg-white outline outline-1 outline-line-strong/40 [--tape-turn:-4deg] empty:hidden dark:border-surface-raised dark:bg-surface-raised", hero && "xl:w-2/5 xl:max-w-56")}>
        <ArtImage key={art} use={art} ratio="square" decorative sizes={hero ? "(min-width: 80rem) 14rem, 6.5rem" : "6.5rem"} className={cn("size-[min(6.5rem,28vw)]", hero && "xl:size-full")} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <Heading className={cn("font-hand text-xl font-semibold", hero && "xl:text-2xl")}>
          <Link href={connectHref()} className="outline-none after:absolute after:inset-0 after:z-10 group-hover:underline group-hover:decoration-margin group-hover:decoration-2 group-hover:underline-offset-4">
            Connect with Christ
          </Link>
        </Heading>
        <div className="mt-1.5" aria-live="polite">
          {format ? (
            <div className="motion-reveal">
              <p className={cn("font-serif text-lg leading-snug font-semibold text-pretty", hero && "xl:text-[1.75rem] xl:leading-[2.125rem]")}>{session ? session.title : CONNECT_FORMAT_DESCRIPTIONS[format]}</p>
              <p className="mt-1 text-sm text-muted">Today · {CONNECT_FORMAT_LABELS[format]}</p>
            </div>
          ) : (
            <div aria-hidden className="flex flex-col gap-2">
              <div className="h-4 w-3/4 animate-pulse rounded-sm bg-line" />
              <div className="h-3 w-28 animate-pulse rounded-sm bg-line" />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
