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
    <article
      className={cn(
        "group relative flex gap-4 overflow-hidden rounded-xl border border-sacred-line bg-sacred p-3 text-sacred-fg transition-colors has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent hover:border-sacred-accent/50",
        hero && "xl:gap-5 xl:self-start xl:p-4",
        className,
      )}
    >
      {hero ? (
        // From xl the painting fills a column as tall as the card (at least 11rem), whatever the title's length.
        <div className="relative size-24 shrink-0 empty:hidden xl:size-auto xl:min-h-44 xl:w-2/5 xl:max-w-56 xl:self-stretch">
          <ArtImage key={art} use={art} ratio="square" decorative sizes="(min-width: 80rem) 14rem, 6rem" className="size-[min(6rem,26vw)] rounded-lg xl:absolute xl:inset-0 xl:aspect-auto xl:size-full" />
        </div>
      ) : (
        <ArtImage key={art} use={art} ratio="square" decorative sizes="6rem" className="size-[min(6rem,26vw)] shrink-0 rounded-lg" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Heading className={cn("text-[1.0625rem] font-bold", hero && "xl:pt-1 xl:text-lg")}>
          <Link href={connectHref()} className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-xl group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
            Connect with Christ
          </Link>
        </Heading>
        <div className={cn("mt-3 border-t border-sacred-line pt-3", hero && "xl:mt-4 xl:pt-4")} aria-live="polite">
          {format ? (
            <div className="motion-reveal">
              <p className="kicker text-sacred-muted">Today · {CONNECT_FORMAT_LABELS[format]}</p>
              <p className={cn("mt-1 font-serif text-[0.9375rem] leading-relaxed", hero && "xl:mt-1.5 xl:text-[1.75rem] xl:leading-[2.125rem] xl:font-medium xl:text-balance")}>{session ? session.title : CONNECT_FORMAT_DESCRIPTIONS[format]}</p>
            </div>
          ) : (
            <div aria-hidden className="flex flex-col gap-2">
              <div className="h-3 w-28 animate-pulse rounded-lg bg-sacred-line" />
              <div className="h-4 w-3/4 animate-pulse rounded-lg bg-sacred-line" />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
