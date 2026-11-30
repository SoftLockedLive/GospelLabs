import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/layout/app-shell";
import { WriteInJournal } from "@/components/study/journal/write-in-journal";
import { PersonalStart, type PersonalPassage, type PersonalTopic } from "@/components/study/personal/personal-start";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { bundlePassage } from "@/domain/study/explorer";
import { notebookHref } from "@/lib/routes";
import { listPassages, STUDY_CONTENT } from "@/lib/study-content";

export const metadata: Metadata = {
  title: "Personal Study",
  description: "Pick a passage or a topic, highlight what stands out, and save it to your Notebook.",
};

const STEPS = ["Pick a passage.", "Select words to highlight. Add a note if you like.", "Tap Save to Notebook."] as const;

/**
 * Personal Study's start page (4.2): the simplest way into studying on your own. Topics are the Scripture
 * Explorer passages' themes; each passage opens in Scripture Explorer.
 */
export default function PersonalStudyPage() {
  const topics = new Map<string, PersonalTopic>();
  const passages: PersonalPassage[] = listPassages().map((passage) => {
    const { sources, themes } = bundlePassage(STUDY_CONTENT, passage);
    const ids = passage.themes.map((theme) => theme.conceptId).filter((id) => !!themes[id]);
    for (const id of ids) topics.set(id, { id, label: themes[id].label });
    return { id: passage.id, title: passage.title, reference: sources[passage.sourceId]?.label ?? passage.title, topics: ids };
  });
  const sortedTopics = [...topics.values()].sort((a, b) => a.label.localeCompare(b.label));

  return (
    <PageContainer className="flex max-w-3xl flex-col gap-8">
      <BackLink href="/study">Study</BackLink>
      <PageHeader eyebrow="Read & reflect" title="Personal Study" />
      <ol aria-label="How it works" className="-mt-4 flex flex-col gap-2">
        {STEPS.map((step, index) => (
          <li key={step} className="flex gap-3 text-base text-fg">
            <span aria-hidden className="w-5 shrink-0 font-semibold tabular-nums text-muted">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
      <PersonalStart passages={passages} topics={sortedTopics} />
      <div className="flex flex-col gap-1 border-t border-line pt-4">
        <p className="text-base text-muted">
          It all goes to your{" "}
          <Link href={notebookHref()} className="font-semibold text-accent hover:text-accent-strong hover:underline">
            Notebook
          </Link>
          .
        </p>
        <WriteInJournal className="self-start" />
      </div>
    </PageContainer>
  );
}
