import { BookOpenText } from "lucide-react";
import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/app-shell";
import { PassageLibrary, type PassageListItem } from "@/components/study/explorer/passage-library";
import { PageCover } from "@/components/ui/art-image";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { bundlePassage } from "@/domain/study/explorer";
import { listPassages, STUDY_CONTENT } from "@/lib/study-content";

export const metadata: Metadata = {
  title: "Scripture Explorer",
  description: "Explore short scripture passages: highlight phrases, trace themes, and connect related scriptures.",
};

export default function ExplorePage() {
  const passages: PassageListItem[] = listPassages().map((passage) => {
    const { sources, themes } = bundlePassage(STUDY_CONTENT, passage);
    return {
      id: passage.id,
      title: passage.title,
      reference: sources[passage.sourceId]?.label ?? passage.title,
      ...(passage.context.speaker ? { speaker: passage.context.speaker } : {}),
      themes: passage.themes.map((theme) => themes[theme.conceptId]).filter((theme) => !!theme).map(({ label, ref }) => ({ label, ref })),
      activityIds: passage.activities.map((activity) => activity.id),
    };
  });

  return (
    <PageContainer className="flex flex-col gap-8">
      <PageCover use="explorer" />
      <PageHeader
        eyebrow="Scripture Explorer"
        title="Explore a passage"
        description="Choose a passage to read closely, highlight, and compare."
      />

      {passages.length ? (
        <PassageLibrary passages={passages} />
      ) : (
        <EmptyState icon={BookOpenText} title="No passages yet" description="Passages for Scripture Explorer are still being prepared." />
      )}
    </PageContainer>
  );
}
