import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/layout/app-shell";
import { GUIDED_TOOLS, INVESTIGATE_ITEM, READ_REFLECT_ITEM, READ_REFLECT_TOOLS, type NavItem } from "@/components/layout/nav-items";
import { PageHeader } from "@/components/ui/page-header";
import { caseFilesHref, puzzlesHref } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Study",
  description: "Solve a puzzle, follow a guided study, work a case file, or read and reflect on your own.",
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
  { href: puzzlesHref(), title: "Puzzles", detail: "Solve a puzzle by reading the verses" },
  { href: INVESTIGATE_ITEM.href, title: "Guided studies", detail: "A real question, step by step, about 15 minutes", tools: GUIDED_TOOLS },
  { href: caseFilesHref(), title: "Case files", detail: "Mark the evidence, then decide what it shows" },
  { href: READ_REFLECT_ITEM.href, title: READ_REFLECT_ITEM.label, detail: "Pick a passage, highlight it, and write", tools: READ_REFLECT_TOOLS },
];

/** The Study tab: the four ways to study, each with its tools. */
export default function StudyPage() {
  return (
    <PageContainer className="flex flex-col gap-8">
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
    </PageContainer>
  );
}

/**
 * One way to study: the whole card opens it (its title is the link's name, stretched over the card), and its tools
 * are small links of their own along the bottom.
 */
function ModeCard({ href, title, detail, tools }: StudyLink) {
  return (
    <div className="group relative flex h-full min-h-20 flex-col gap-1 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-raised sm:p-5">
      {/* The focus ring goes round the whole card, which is what the link opens. */}
      <Link
        href={href}
        className="flex items-center justify-between gap-2 font-serif text-xl font-medium text-fg outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
      >
        {title}
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </Link>
      <span className="text-sm text-muted">{detail}</span>
      {tools && (
        <ul aria-label={`More in ${title}`} className="relative mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {tools.map(({ href: toolHref, label, icon: Icon }) => (
            <li key={toolHref}>
              <Link href={toolHref} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:text-accent-strong">
                <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
