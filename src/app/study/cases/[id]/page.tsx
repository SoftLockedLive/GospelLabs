import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReadingContainer } from "@/components/layout/app-shell";
import { CaseFileView } from "@/components/study/cases/case-file-view";
import { caseFileMinutes } from "@/domain/study/time-estimates";
import { getCaseFile, listCaseFiles, STUDY_CONTENT } from "@/lib/study-content";

type Props = { params: Promise<{ id: string }> };

/** Every case file is prerendered; any other id is a 404 (static export). */
export const dynamicParams = false;

const NO_CONTENT_YET = "coming-soon";

export function generateStaticParams() {
  const ids = listCaseFiles().map((caseFile) => ({ id: caseFile.id }));
  return ids.length ? ids : [{ id: NO_CONTENT_YET }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const caseFile = getCaseFile((await params).id);
  if (!caseFile) return { title: "Case file not found" };
  return { title: caseFile.title, description: caseFile.question };
}

export default async function CaseFilePage({ params }: Props) {
  const caseFile = getCaseFile((await params).id);
  if (!caseFile) notFound();
  const conceptLabels = Object.fromEntries(caseFile.concepts.map((id) => [id, STUDY_CONTENT.concepts.get(id)?.label ?? id]));
  return (
    <ReadingContainer>
      <CaseFileView caseFile={caseFile} conceptLabels={conceptLabels} minutes={caseFileMinutes(caseFile)} />
    </ReadingContainer>
  );
}
