"use client";

/**
 * The way to the Advent calendar, from December 1 to January 6 (the learner's own date) only: one quiet row
 * under today's puzzle on Home, and the first row on Study › Puzzles. Outside the season it renders nothing.
 */
import { ChevronRight, Star } from "lucide-react";
import Link from "next/link";
import { useToday } from "@/components/daily/use-today";
import { ADVENT_DAYS, adventProgress } from "@/domain/daily/advent";
import { localDateKey } from "@/domain/daily/date";
import { cn } from "@/lib/cn";
import { christmasHref } from "@/lib/routes";
import { isChristmasSeason } from "@/lib/season";

/** "day 12 of 25", or "all 25 doors open" after Christmas. */
export function adventStatus(now: Date): string {
  const progress = adventProgress(localDateKey(now));
  return progress.phase === "during" ? `day ${progress.day} of ${ADVENT_DAYS}` : `all ${ADVENT_DAYS} doors open`;
}

/** Home's row: "Advent calendar · day 12 of 25". */
export function AdventHomeRow({ className }: { className?: string }) {
  const now = useToday();
  if (!now || !isChristmasSeason(now)) return null;
  return (
    <Link
      href={christmasHref()}
      data-advent-entry
      className={cn("group flex min-h-12 w-full max-w-xl items-center gap-3 rounded-xl border border-line px-4 py-2.5 hover:bg-surface-raised", className)}
    >
      <Star aria-hidden fill="currentColor" strokeWidth={1.5} className="size-4 shrink-0 text-season" />
      <span className="min-w-0 flex-1 text-fg">
        <span className="font-semibold">Advent calendar</span>
        <span className="text-muted"> · {adventStatus(now)}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Study › Puzzles' first row, styled like a puzzle pack's. */
export function AdventPackRow() {
  const now = useToday();
  if (!now || !isChristmasSeason(now)) return null;
  return (
    <li>
      <Link href={christmasHref()} data-advent-entry className="group flex min-h-16 items-center gap-4 py-3 hover:bg-surface-raised sm:px-2">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[1.0625rem] font-semibold text-fg">
            Advent calendar
            <Star aria-hidden fill="currentColor" strokeWidth={1.5} className="size-4 shrink-0 text-season" />
          </span>
          <span className="block text-sm text-muted">A door a day until Christmas.</span>
          <span className="block text-sm text-muted">{capitalize(adventStatus(now))}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
