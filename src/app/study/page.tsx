import { ChevronRight, FileSearch, PenLine, Puzzle, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/layout/app-shell";
import { CHARACTER_ITEM, EXPLORER_ITEM, INVESTIGATE_ITEM, MAP_ITEM, QUESTION_BANK_ITEM } from "@/components/layout/nav-items";
import { PageHeader } from "@/components/ui/page-header";
import { caseFilesHref, personalStudyHref, puzzlesHref } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Study",
  description: "Solve a puzzle, follow a guided study, work a case file, or read and reflect on your own.",
};

interface StudyLink {
  href: string;
  title: string;
  detail: string;
  icon: LucideIcon;
}

/**
 * The four ways to study (4.4), each named by what you do and each its own kind of screen: Puzzles (a puzzle
 * you solve by reading), Guided studies (the investigations), Case files (question, evidence, your conclusion),
 * and Read & reflect (Personal Study).
 */
const MODES: readonly StudyLink[] = [
  { href: puzzlesHref(), title: "Puzzles", detail: "Solve a puzzle by reading the verses", icon: Puzzle },
  { href: INVESTIGATE_ITEM.href, title: "Guided studies", detail: "A real question, step by step, about 15 minutes", icon: INVESTIGATE_ITEM.icon },
  { href: caseFilesHref(), title: "Case files", detail: "Mark the evidence, then decide what it shows", icon: FileSearch },
  { href: personalStudyHref(), title: "Read & reflect", detail: "Pick a passage, highlight it, and write", icon: PenLine },
];

/** Tools every mode leads to. Every older page keeps its own address. */
const MORE: readonly StudyLink[] = [
  { href: EXPLORER_ITEM.href, title: EXPLORER_ITEM.label, detail: "Read a passage phrase by phrase", icon: EXPLORER_ITEM.icon },
  { href: CHARACTER_ITEM.href, title: CHARACTER_ITEM.label, detail: "His attributes, and how He showed them", icon: CHARACTER_ITEM.icon },
  { href: QUESTION_BANK_ITEM.href, title: QUESTION_BANK_ITEM.label, detail: "Questions to dig into", icon: QUESTION_BANK_ITEM.icon },
  { href: MAP_ITEM.href, title: MAP_ITEM.label, detail: "How your discoveries connect", icon: MAP_ITEM.icon },
];

/** The Study tab: the four ways to study, then the tools. */
export default function StudyPage() {
  return (
    <PageContainer className="flex max-w-3xl flex-col gap-8">
      <PageHeader title="Study" />
      <section aria-labelledby="study-modes">
        <h2 id="study-modes" className="sr-only">
          Ways to study
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {MODES.map((mode) => (
            <li key={mode.href}>
              <ModeCard {...mode} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="study-more">
        <h2 id="study-more" className="text-heading text-fg">
          More ways in
        </h2>
        <ul className="mt-2 flex flex-col divide-y divide-line border-y border-line">
          {MORE.map((link) => (
            <li key={link.href}>
              <StudyRow {...link} />
            </li>
          ))}
        </ul>
      </section>
    </PageContainer>
  );
}

/** One way to study: a single tappable card, its title as its name. */
function ModeCard({ href, title, detail, icon: Icon }: StudyLink) {
  return (
    <Link href={href} className="group flex h-full min-h-28 flex-col gap-2 rounded-xl border border-line bg-surface p-4 hover:bg-surface-raised sm:p-5">
      <Icon aria-hidden className="size-6 text-muted" strokeWidth={1.75} />
      <span className="flex items-center justify-between gap-2 font-serif text-xl font-medium text-fg">
        {title}
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </span>
      <span className="text-sm text-muted">{detail}</span>
    </Link>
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
