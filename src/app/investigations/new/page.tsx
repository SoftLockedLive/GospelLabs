import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/app-shell";
import { RetiredResearch } from "@/components/investigations/retired-research";

export const metadata: Metadata = { title: "My research" };

/** My research was retired in 4.2: a notice, and a way to export any research saved on this device. */
export default function NewInvestigationPage() {
  return (
    <PageContainer>
      <RetiredResearch />
    </PageContainer>
  );
}
