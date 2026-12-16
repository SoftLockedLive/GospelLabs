import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/layout/app-shell";
import {
  GUIDED_TOOLS,
  INVESTIGATE_ITEM,
  READ_REFLECT_ITEM,
  READ_REFLECT_TOOLS,
  type NavItem,
} from "@/components/layout/nav-items";
import { PageHeader } from "@/components/ui/page-header";
import { PaintingPage } from "@/components/ui/painting-page";
import { caseFilesHref, puzzlesHref } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Study",
  description:
    "Solve a puzzle, follow a guided study, work a case file, or read and reflect on your own.",
};

interface StudyLink {
  href: string;
  title: string;
  detail: string;
  /** Tools that belong to this way (4.8: they used to sit apart under "More ways in"). Each keeps its own address. */
  tools?: readonly NavItem[];
}

/**
 * The four ways to study (4.4), each named by what you do and each its own kind of screen: Puzzles (a puzzle
 * you solve by reading), Guided studies (the investigations), Case files (question, evidence, your conclusion),
 * and Read & reflect (Personal Study). The sidebar lists the same four. The older tools sit inside the way they
 * belong to: Character of Christ's attribute studies with the guided studies; Scripture Explorer, the Question
 * Bank, and the Discovery Map with Read & reflect.
 */
const MODES: readonly StudyLink[] = [
  {
    href: puzzlesHref(),
    title: "Puzzles",
    detail: "Solve a puzzle by reading the verses",
  },
  {
    href: INVESTIGATE_ITEM.href,
    title: "Guided studies",
    detail: "A real question, step by step, about 15 minutes",
    tools: GUIDED_TOOLS,
  },
  {
    href: caseFilesHref(),
    title: "Case files",
    detail: "Mark the evidence, then decide what it shows",
  },
  {
    href: READ_REFLECT_ITEM.href,
    title: READ_REFLECT_ITEM.label,
    detail: "Pick a passage, highlight it, and write",
    tools: READ_REFLECT_TOOLS,
  },
];

/** The Study tab: the four ways to study, each with its tools. */
export default function StudyPage() {
  return (
    <PaintingPage use="explorer">
      <PageContainer className="flex flex-col gap-8">
        <PageHeader title="Study" />
        <section aria-labelledby="study-modes">
          <h2 id="study-modes" className="sr-only">
            Ways to study
          </h2>
          {/* A contents page (2026-12-07): the four ways down the ruled lines, each one's tools written in under it. */}
          <ul className="border-t-[1.5px] border-line sm:grid sm:grid-cols-2 sm:gap-x-10">
            {MODES.map((mode) => (
              <li key={mode.href}>
                <ModeCard {...mode} />
              </li>
            ))}
          </ul>
        </section>
      </PageContainer>
    </PaintingPage>
  );
}

/**
 * One way to study: the whole card opens it (its title is the link's name, stretched over the card), and its tools
 * are small links of their own along the bottom.
 */
function ModeCard({ href, title, detail, tools }: StudyLink) {
  return (
    <div className="group relative flex h-full flex-col border-b border-line py-4">
      {/* The whole row opens it; the focus ring goes round the row. */}
      <Link
        href={href}
        className="flex items-center justify-between gap-2 font-serif text-[1.5rem] leading-tight font-semibold text-fg outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-offset-2 focus-visible:after:outline-accent group-hover:underline group-hover:decoration-margin group-hover:decoration-2 group-hover:underline-offset-6"
      >
        {title}
        <ChevronRight
          aria-hidden
          className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
        />
      </Link>
      <span className="mt-1 text-[0.9375rem] text-muted">{detail}</span>
      {tools && (
        <ul
          aria-label={`More in ${title}`}
          className="relative mt-1 flex flex-wrap gap-x-5"
        >
          {tools.map(({ href: toolHref, label }) => (
            <li key={toolHref}>
              <Link
                href={toolHref}
                className="font-hand inline-flex min-h-11 items-center text-base font-semibold text-accent underline decoration-accent/35 decoration-[1.5px] underline-offset-4 hover:text-accent-strong"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
