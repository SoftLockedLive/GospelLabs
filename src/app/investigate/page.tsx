import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/app-shell";
import { InvestigationLibrary } from "@/components/study/player/investigation-library";
import { summarizeInvestigation } from "@/components/study/player/library";
import { PageHeader } from "@/components/ui/page-header";
import { listInvestigations, STUDY_CONTENT } from "@/lib/study-content";

export const metadata: Metadata = {
  title: "Guided investigations",
  description: "Start with a real question, look closely at the evidence, and save what you discover.",
};

export default function InvestigatePage() {
  // Summaries only: the full content of each investigation loads on its own page.
  const items = listInvestigations().map((investigation) => summarizeInvestigation(investigation, STUDY_CONTENT));
  return (
    <PageContainer>
      <div className="flex flex-col gap-8">
        {/* Each card gives its own time, and a step says "Your place is saved" when it's finished. */}
        <PageHeader title="Guided investigations" description="Real questions, looked at through the scriptures and prophets." />
        <InvestigationLibrary items={items} />
      </div>
    </PageContainer>
  );
}
