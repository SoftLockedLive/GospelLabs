"use client";

/**
 * Christmas (4.5): an Advent calendar of 25 doors, December 1 to 25, each that date's daily puzzle (read by date
 * from the puzzle list, so it follows whatever the daily content says). The doors hang scattered like a real
 * calendar, with 25 the big one. A door is locked until its date (tapping it says when it opens), today's is
 * marked, and past doors stand open on their painting (src/lib/advent-art.ts), so the calendar fills with art as
 * December goes on; each opens that date's puzzle: its result if it was played on the day, else practice, as on
 * /daily. Today's door swings open first, unless motion is off. Under the calendar: the Christmas Connect series,
 * case file and puzzle pack.
 */
import { Check, ChevronRight, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { useToday } from "@/components/daily/use-today";
import { BackLink } from "@/components/ui/back-link";
import { Skeleton } from "@/components/ui/skeleton";
import { ADVENT_DAYS, adventDoors, adventProgress, DOOR_ORDER, type AdventDoor } from "@/domain/daily/advent";
import { formatShortDateKey, localDateKey, type DateKey } from "@/domain/daily/date";
import { DAILY_TYPE_LABELS, type DailyType } from "@/domain/daily/schema";
import type { DoorArt } from "@/lib/advent-art";
import { cn } from "@/lib/cn";
import { currentMotionLevel } from "@/lib/preferences";
import { dailyHref, puzzlesHref } from "@/lib/routes";
import { isChristmasSeason } from "@/lib/season";
import { useDailyResults } from "@/persistence/study-hooks";

export interface AdventPuzzle {
  id: string;
  date: DateKey;
  type: DailyType;
  title: string;
}

/** One of the season's other things to do, under the calendar. */
export interface AdventExtra {
  id: string;
  kicker: string;
  title: string;
  meta: string;
  href: string;
  /** Where it goes outside December 1 to January 6, if somewhere else. */
  outOfSeasonHref?: string;
}

/** How long a door takes to swing open before its puzzle opens, by motion level. */
const OPEN_MS = { full: 420, subtle: 200 } as const;

/** Door 25's place: the middle of the 5-wide grid on phones, and right of centre in the 7-wide one from sm. */
const BIG_DOOR = "col-start-2 col-span-3 row-start-3 row-span-2 sm:col-start-5 sm:col-span-2 sm:row-start-2 sm:row-span-2";

/**
 * A door's name for screen readers. It starts with what the door shows ("10 Today", "25 Christmas"), so speech
 * control users can say what they see.
 */
function doorLabel(door: AdventDoor<AdventPuzzle>): string {
  const name = `December ${door.day}${door.day === ADVENT_DAYS ? " Christmas" : ""}`;
  const type = door.puzzle && DAILY_TYPE_LABELS[door.puzzle.type];
  switch (door.state) {
    case "locked":
      return `${name}, locked`;
    case "empty":
      return `${name}, no puzzle`;
    case "today":
      return `${name}${door.day === ADVENT_DAYS ? "" : " Today"}: ${type}`;
    case "open":
      return `${name}: ${type}`;
    case "played":
      return `${name}${door.isToday ? ", today" : ""}: ${type}, done`;
  }
}

export function AdventCalendar({ puzzles, art, extras }: { puzzles: AdventPuzzle[]; art: Record<number, DoorArt>; extras: AdventExtra[] }) {
  const now = useToday();
  const results = useDailyResults();
  const ready = !!now && results.status !== "loading";
  const today = now ? localDateKey(now) : null;
  const played = new Set(results.status === "ready" ? results.value.records.map((result) => result.date) : []);
  const doors = ready && today ? adventDoors(puzzles, played, today) : null;
  const season = !!now && isChristmasSeason(now);

  return (
    <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-12 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby="advent-heading" className="flex min-w-0 flex-col gap-5">
        <BackLink href={puzzlesHref()}>Puzzles</BackLink>
        <header className="flex flex-col gap-1">
          <p className="kicker flex items-center gap-2 text-muted">
            Christmas
            <Star aria-hidden fill="currentColor" strokeWidth={1.5} className="size-4 shrink-0 text-season" />
          </p>
          <h1 id="advent-heading" className="text-title text-fg">
            Advent calendar
          </h1>
          <p data-testid="advent-progress" className="min-h-6 text-base text-muted">
            {today && progressLine(today)}
          </p>
        </header>
        {doors ? <DoorGrid doors={doors} art={art} /> : <GridSkeleton />}
      </section>

      <aside aria-labelledby="more-christmas-heading" className="flex flex-col gap-4">
        <h2 id="more-christmas-heading" className="text-heading text-fg">
          More for Christmas
        </h2>
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {extras.map((extra) => (
            <li key={extra.id}>
              <Link
                href={!season && extra.outOfSeasonHref ? extra.outOfSeasonHref : extra.href}
                className="group flex min-h-16 items-center gap-3 py-3 hover:bg-surface-raised sm:px-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-muted">{extra.kicker}</span>
                  <span className="block font-semibold text-fg">{extra.title}</span>
                  <span className="block text-sm text-muted">{extra.meta}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

function progressLine(today: DateKey): string {
  const progress = adventProgress(today);
  if (progress.phase === "before") return progress.daysToGo === 1 ? "Starts tomorrow" : "Starts December 1";
  if (progress.phase === "during") return `Day ${progress.day} of ${ADVENT_DAYS}`;
  return "Every door is open";
}

function DoorGrid({ doors, art }: { doors: AdventDoor<AdventPuzzle>[]; art: Record<number, DoorArt> }) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const [opening, setOpening] = useState<{ day: number; ms: number } | null>(null);
  const byDay = new Map(doors.map((door) => [door.day, door]));
  // The doors hang scattered (DOOR_ORDER), but the list is in date order, so screen readers and the keyboard go
  // December 1, 2, 3…; CSS `order` puts each door in its scattered place (persona pass 2026-11-30).
  const hungAt = new Map([ADVENT_DAYS, ...DOOR_ORDER].map((day, index) => [day, index]));
  const byDate = [...byDay.values()].sort((a, b) => a.day - b.day);

  function open(event: MouseEvent<HTMLAnchorElement>, door: AdventDoor<AdventPuzzle>, href: string) {
    setNote(null);
    if (opening || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const level = currentMotionLevel();
    // Only a closed door (today's) swings open; past doors already stand open. Motion off goes straight there.
    if (level === "off" || door.state !== "today") return;
    event.preventDefault();
    setOpening({ day: door.day, ms: OPEN_MS[level] });
    window.setTimeout(() => router.push(href), OPEN_MS[level]);
  }

  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Doors" className="grid grid-flow-dense grid-cols-5 gap-2 sm:grid-cols-7 sm:gap-3">
        {byDate.map((door) => (
          <li key={door.day} style={{ order: hungAt.get(door.day) }} className={cn("min-w-0", door.day === ADVENT_DAYS ? BIG_DOOR : "aspect-square")}>
            <Door
              door={door}
              art={art[door.day]}
              big={door.day === ADVENT_DAYS}
              opening={opening?.day === door.day ? opening.ms : null}
              onOpen={open}
              onLocked={() => setNote(`Opens ${formatShortDateKey(door.date)}`)}
            />
          </li>
        ))}
      </ul>
      <p role="status" className="min-h-6 text-sm font-semibold text-fg">
        {note}
      </p>
    </div>
  );
}

interface DoorProps {
  door: AdventDoor<AdventPuzzle>;
  /** The painting behind the door, if it has one. */
  art?: DoorArt;
  big: boolean;
  /** The door is swinging open, over this many milliseconds. */
  opening: number | null;
  onOpen: (event: MouseEvent<HTMLAnchorElement>, door: AdventDoor<AdventPuzzle>, href: string) => void;
  onLocked: () => void;
}

/** Doors have the puzzle tiles' depth: a heavier bottom edge, drawn with the border, never a shadow. */
const FRAME = "relative block size-full rounded-xl [perspective:700px]";

function Door({ door, art, big, opening, onOpen, onLocked }: DoorProps) {
  const number = (
    <span aria-hidden className={cn("font-serif leading-none font-medium tabular-nums", big ? "text-5xl sm:text-6xl" : "text-2xl sm:text-3xl")}>
      {door.day}
    </span>
  );

  if (door.state === "locked" || door.state === "empty") {
    return (
      <button
        type="button"
        aria-label={doorLabel(door)}
        data-door={door.day}
        data-state={door.state}
        onClick={onLocked}
        className={cn(
          FRAME,
          "flex cursor-default flex-col items-center justify-center border border-b-4 bg-season/[0.06] text-subtle",
          door.state === "empty" ? "border-dashed border-line-strong" : "border-season/25",
        )}
      >
        {number}
        {big && " "}
        {big && <BigDoorMark />}
      </button>
    );
  }

  const href = dailyHref(door.isToday ? {} : { date: door.date });
  const painting = art && (
    // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer
    <img
      src={art.src}
      alt=""
      loading="lazy"
      decoding="async"
      style={{ objectPosition: art.position }}
      className="absolute inset-0 size-full rounded-[inherit] bg-surface-sunken object-cover"
    />
  );

  if (door.state !== "today") {
    // A past door stands open, showing its painting (and a check once it was played on the day).
    return (
      <Link
        href={href}
        aria-label={doorLabel(door)}
        data-door={door.day}
        data-state={door.state}
        onClick={(event) => onOpen(event, door, href)}
        className={cn(FRAME, "group overflow-hidden border border-b-4 bg-surface-sunken", door.isToday ? "border-2 border-b-4 border-season" : "border-line-strong/60")}
      >
        {painting ?? <Star aria-hidden fill="currentColor" strokeWidth={1.5} className="absolute inset-0 m-auto size-5 text-season" />}
        <NumberTag day={door.day} big={big} />
        {door.state === "played" && (
          <span aria-hidden className={cn("absolute top-1 right-1 flex items-center justify-center rounded-full bg-surface", big ? "size-7" : "size-5")}>
            <Check className={cn("text-green", big ? "size-5" : "size-3.5")} strokeWidth={3} />
          </span>
        )}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      aria-label={doorLabel(door)}
      data-door={door.day}
      data-state={door.state}
      data-opening={opening !== null || undefined}
      onClick={(event) => onOpen(event, door, href)}
      className={cn(FRAME, "group")}
    >
      {/* The inside, seen as the door swings open: its painting. */}
      <span aria-hidden className="absolute inset-0 overflow-hidden rounded-xl border border-b-4 border-line bg-surface-sunken">
        {painting}
      </span>
      <span
        style={opening !== null ? { transform: "rotateY(-105deg)", transitionDuration: `${opening}ms` } : undefined}
        className={cn(
          "absolute inset-0 flex origin-left flex-col items-center justify-center rounded-xl border-2 border-b-[5px] border-season bg-surface text-season [backface-visibility:hidden]",
          "transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-off:transition-none",
          "motion-on:group-hover:[transform:rotateY(-12deg)] motion-on:group-active:[transform:rotateY(-18deg)]",
        )}
      >
        {/* The door's warm face, over an opaque one so the painting never shows through. */}
        <span aria-hidden className="absolute inset-0 rounded-[10px] bg-season/[0.16]" />
        <span className="relative flex flex-col items-center">
          {number}
          {!big && " "}
          {!big && <span className="mt-0.5 text-[0.6875rem] leading-none font-semibold text-fg sm:mt-1 sm:text-xs">Today</span>}
          {big && " "}
        {big && <BigDoorMark />}
        </span>
      </span>
    </Link>
  );
}

/** An open door's number, on a small plate over its painting. */
function NumberTag({ day, big }: { day: number; big: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute bottom-1 left-1 flex items-center gap-1 rounded-md bg-surface font-serif leading-none font-medium text-fg tabular-nums",
        big ? "px-2 py-1.5 text-xl" : "px-1.5 py-1 text-sm",
      )}
    >
      {day}
      {big && " "}
      {big && <span className="font-sans text-sm font-semibold">Christmas</span>}
    </span>
  );
}

/** Door 25's star and name. */
function BigDoorMark() {
  return (
    <span aria-hidden className="mt-2 flex items-center gap-1.5 text-sm font-semibold">
      <Star fill="currentColor" strokeWidth={1.5} className="size-4 text-season" />
      Christmas
    </span>
  );
}

function GridSkeleton() {
  return (
    <div role="status" aria-label="Loading the calendar" className="grid grid-flow-dense grid-cols-5 gap-2 sm:grid-cols-7 sm:gap-3">
      <Skeleton className={cn(BIG_DOOR, "rounded-xl")} />
      {DOOR_ORDER.map((day) => (
        <Skeleton key={day} className="aspect-square rounded-xl" />
      ))}
    </div>
  );
}
