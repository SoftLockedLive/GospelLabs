import Link from "next/link";
import { ORIGIN_LABELS, splitConcepts } from "@/domain/study/notebook";
import type { DiscoveryCard } from "@/domain/study/user-data";
import { formatDate } from "@/lib/format";
import { notebookHref } from "@/lib/routes";
import { ConceptChip } from "./concept-chip";
import { ORIGIN_ICONS } from "./origin";

const MAX_CHIPS = 4;

export const cardLinkId = (cardId: string) => `notebook-card-${cardId}`;

/** One Discovery Card in the Notebook list. The whole card opens it. */
export function DiscoveryCardItem({ card }: { card: DiscoveryCard }) {
  const Icon = ORIGIN_ICONS[card.origin.kind];
  const { discovered, suggested } = splitConcepts(card);
  const chips = [...discovered, ...suggested];
  const shown = chips.slice(0, MAX_CHIPS);
  const headingId = `${cardLinkId(card.id)}-title`;

  return (
    // A 3x5 index card (2026-12-07): the title over the red rule, the question on the blue rules below it, and
    // the date written in the corner. The whole card opens it.
    <article aria-labelledby={headingId} className="index-card group relative flex h-full flex-col transition-colors hover:border-fg/60">
      <div className="index-card-head flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-4 pt-3 pb-1.5 sm:px-5">
        <h3 id={headingId} className="min-w-0 font-serif text-[1.1875rem] leading-snug font-semibold break-words text-fg">
          <Link
            id={cardLinkId(card.id)}
            href={notebookHref(card.id)}
            className="rounded-sm after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-offset-2 focus-visible:after:outline-accent group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4"
          >
            {card.title}
          </Link>
        </h3>
        <time dateTime={card.createdAt} className="kicker shrink-0 text-muted">
          {formatDate(card.createdAt)}
        </time>
      </div>
      <div className="ruled flex flex-1 flex-col px-4 pb-1 [--rule-gap:1.75rem] sm:px-5">
        <p className="text-xs leading-[1.75rem] text-muted">
          <Icon aria-hidden className="mr-1.5 inline size-3.5 align-[-2px]" />
          {ORIGIN_LABELS[card.origin.kind]}
        </p>
        {card.question && <p className="line-clamp-2 text-[0.9375rem] break-words text-fg">{card.question}</p>}

        {shown.length > 0 && (
          <ul aria-label="Concepts" className="flex flex-wrap gap-x-3">
            {shown.map((concept) => (
              <li key={concept.ref} className="max-w-full">
                <ConceptChip concept={concept} />
              </li>
            ))}
            {chips.length > shown.length && <li className="text-xs text-subtle">+{chips.length - shown.length} more</li>}
          </ul>
        )}

        <dl className="mt-auto flex flex-wrap gap-x-3 text-xs text-subtle">
          {card.sources.length > 0 && <Stat term="Sources" value={card.sources.length} one="source" many="sources" />}
          {card.connections.length > 0 && <Stat term="Connections" value={card.connections.length} one="connection" many="connections" />}
          {card.highlights.length > 0 && <Stat term="Highlights" value={card.highlights.length} one="highlight" many="highlights" />}
          {card.notes.trim() && (
            <div className="inline-flex items-center">
              <dt className="sr-only">Notes</dt>
              <dd className="font-hand text-sm text-fg">Your note</dd>
            </div>
          )}
        </dl>
      </div>
    </article>
  );
}

function Stat({ term, value, one, many }: { term: string; value: number; one: string; many: string }) {
  return (
    <div className="inline-flex items-center gap-1">
      <dt className="sr-only">{term}</dt>
      <dd>
        <span className="text-muted">{value}</span> {value === 1 ? one : many}
      </dd>
    </div>
  );
}
