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
  title: "Read & reflect",
  description: "Pick a passage or a topic, highlight what stands out, and save it to your Notebook.",
};

/**
 * Read & reflect (Personal Study in 4.2): the simplest way into studying on your own. The passages come first;
 * topics (the Scripture Explorer passages' themes) narrow them. Each passage opens in Scripture Explorer.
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
      <PageHeader title="Read & reflect" description="Pick a passage, highlight what stands out, and write." />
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
