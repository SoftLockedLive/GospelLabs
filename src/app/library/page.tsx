import { NotebookTabs } from "lucide-react";
import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/app-shell";
import { LibraryView } from "@/components/library/library-view";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { newInvestigationHref } from "@/lib/routes";

export const metadata: Metadata = { title: "My research" };

export default function LibraryPage() {
  return (
    <PageContainer className="flex flex-col gap-8">
      <PageHeader
        title="My research"
        actions={
          <ButtonLink href={newInvestigationHref()}>
            <NotebookTabs aria-hidden />
            New research project
          </ButtonLink>
        }
      />
      <LibraryView />
    </PageContainer>
  );
}
