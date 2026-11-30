import { ChevronRight, PenLine, Puzzle, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/layout/app-shell";
import { CHARACTER_ITEM, EXPLORER_ITEM, INVESTIGATE_ITEM, LIBRARY_ITEM, MAP_ITEM, QUESTION_BANK_ITEM } from "@/components/layout/nav-items";
import { PageHeader } from "@/components/ui/page-header";
import { dailyHistoryHref, newInvestigationHref } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Study",
  description: "Follow a guided study, explore the scriptures, or study a question of your own.",
};

interface StudyLink {
  href: string;
  title: string;
  detail: string;
  icon: LucideIcon;
}

/** The study modes, by what you do (4.0). Every older page keeps its own address. */
const MODES: readonly { id: string; title: string; links: readonly StudyLink[] }[] = [
  {
    id: "follow",
    title: "Follow a study",
    links: [{ href: INVESTIGATE_ITEM.href, title: "Guided investigations", detail: "A real question, step by step", icon: INVESTIGATE_ITEM.icon }],
  },
  {
    id: "explore",
    title: "Explore scripture",
    links: [
      { href: EXPLORER_ITEM.href, title: EXPLORER_ITEM.label, detail: "Read a passage phrase by phrase", icon: EXPLORER_ITEM.icon },
      { href: QUESTION_BANK_ITEM.href, title: QUESTION_BANK_ITEM.label, detail: "Questions to dig into", icon: QUESTION_BANK_ITEM.icon },
      { href: MAP_ITEM.href, title: MAP_ITEM.label, detail: "How your discoveries connect", icon: MAP_ITEM.icon },
    ],
  },
  {
    id: "own",
    title: "Your own study",
    links: [{ href: newInvestigationHref(), title: "Study your own question", detail: "Work it out from the scriptures", icon: PenLine }],
  },
  {
    id: "know-him",
    title: "Know Him",
    links: [{ href: CHARACTER_ITEM.href, title: CHARACTER_ITEM.label, detail: "His attributes, and how He showed them", icon: CHARACTER_ITEM.icon }],
  },
];

/** The Study tab: every way to study, as plain lists. */
export default function StudyPage() {
  return (
    <PageContainer className="flex max-w-3xl flex-col gap-8">
      <PageHeader title="Study" />
      {MODES.map((mode) => (
        <section key={mode.id} aria-labelledby={`study-${mode.id}`}>
          <h2 id={`study-${mode.id}`} className="text-heading text-fg">
            {mode.title}
          </h2>
          <ul className="mt-2 flex flex-col divide-y divide-line border-y border-line">
            {mode.links.map((link) => (
              <li key={link.href}>
                <StudyRow {...link} />
              </li>
            ))}
          </ul>
          {mode.id === "own" && (
            <Link href={LIBRARY_ITEM.href} className="mt-2 inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-accent hover:text-accent-strong">
              {LIBRARY_ITEM.label}
            </Link>
          )}
        </section>
      ))}
      <Link
        href={dailyHistoryHref()}
        className="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg text-sm font-semibold text-accent hover:text-accent-strong"
      >
        <Puzzle aria-hidden className="size-4" />
        Past puzzles
      </Link>
    </PageContainer>
  );
}

function StudyRow({ href, title, detail, icon: Icon }: StudyLink) {
  return (
    <Link href={href} className="group flex min-h-16 items-center gap-4 rounded-lg py-3 hover:bg-surface-raised sm:px-2">
      <Icon aria-hidden className="size-6 shrink-0 text-muted" strokeWidth={1.75} />
      <span className="min-w-0 flex-1">
        <span className="block text-[1.0625rem] font-semibold text-fg">{title}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
