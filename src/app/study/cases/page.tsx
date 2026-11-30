import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/app-shell";
import { CaseFileList } from "@/components/study/cases/case-file-list";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { caseFileMinutes } from "@/domain/study/time-estimates";
import { listCaseFiles } from "@/lib/study-content";

export const metadata: Metadata = {
  title: "Case files",
  description: "One question, a few passages to read and mark, and the answer the evidence supports.",
};

/** Study › Case files (4.4). */
export default function CaseFilesPage() {
  const cases = listCaseFiles().map((caseFile) => ({
    id: caseFile.id,
    title: caseFile.title,
    question: caseFile.question,
    hook: caseFile.hook,
    passages: caseFile.evidence.length,
    minutes: caseFileMinutes(caseFile),
    shape: { evidence: caseFile.evidence, connect: caseFile.connect, conclusion: caseFile.conclusion },
  }));
  return (
    <PageContainer className="flex max-w-3xl flex-col gap-6">
      <BackLink href="/study">Study</BackLink>
      <PageHeader title="Case files" description="Read each passage, mark what it says, then decide what the evidence shows." />
      <CaseFileList cases={cases} />
    </PageContainer>
  );
}
