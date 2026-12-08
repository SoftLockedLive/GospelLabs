import Link from "next/link";
import type { CSSProperties } from "react";
import type { DiscoveryCard, DiscoveryOrigin } from "@/domain/study/user-data";
import { journalHref, mapHref, notebookHref } from "@/lib/routes";
import { relativeDay } from "./time";

const ORIGIN_LABELS: Record<DiscoveryOrigin, string> = {
  investigation: "Guided study",
  passage: "Scripture Explorer",
  attribute: "Character of Christ",
  connect: "Connect with Christ",
  daily: "Daily puzzle",
  "pack-puzzle": "Puzzle pack",
  "case-file": "Case file",
};

/** How many recent cards the dashboard shows. */
export const RECENT_DISCOVERIES = 3;

/** The latest Discovery Cards, with ways into the Notebook and the Map. Home shows it only once there is one. */
export function RecentDiscoveries({ cards, now }: { cards: readonly DiscoveryCard[]; now: Date | null }) {
  return (
    <div className="flex flex-col gap-4">
      {/* The newest index cards, a little out of line, the way they sit in a pocket of the notebook. */}
      <ul className="flex flex-col gap-4 pt-3 sm:grid sm:grid-cols-3 [&>li:nth-child(odd)]:-rotate-[0.5deg] [&>li:nth-child(even)]:rotate-[0.6deg]">
        {cards.map((card, index) => (
          <li key={card.id} className="motion-reveal" style={{ "--motion-index": index } as CSSProperties}>
            <article className="index-card group relative h-full has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent">
              <div className="index-card-head flex items-baseline justify-between gap-3 px-4 pt-2.5 pb-1">
                <h3 className="min-w-0 font-serif text-[1.0625rem] leading-snug font-semibold text-fg">
                  <Link href={notebookHref(card.id)} className="outline-none after:absolute after:inset-0 group-hover:underline group-hover:underline-offset-4">
                    {card.title}
                  </Link>
                </h3>
                {now && <p className="kicker shrink-0 text-muted">Saved {relativeDay(card.createdAt, now)}</p>}
              </div>
              <div className="ruled px-4 [--rule-gap:1.625rem]">
                {card.question && <p className="line-clamp-2 text-[0.9375rem] text-fg">{card.question}</p>}
                <p className="text-xs text-muted">{ORIGIN_LABELS[card.origin.kind]}</p>
              </div>
            </article>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap gap-x-5">
        <Link href={notebookHref()} className="inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/35 decoration-[1.5px] underline-offset-4 hover:text-accent-strong">
          Open your Notebook
        </Link>
        <Link href={mapHref()} className="inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/35 decoration-[1.5px] underline-offset-4 hover:text-accent-strong">
          Open your Map
        </Link>
        <Link href={journalHref()} className="inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/35 decoration-[1.5px] underline-offset-4 hover:text-accent-strong">
          Your journal
        </Link>
      </p>
    </div>
  );
}
