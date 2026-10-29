"use client";

import { Field, Textarea } from "@/components/ui/input";
import { ClaimList } from "../claims/claim-list";
import { EvidenceReferencePanel } from "../evidence/evidence-reference-panel";
import type { SectionProps } from "../types";

export function AnalysisSection({ investigation, actions, onNavigate }: SectionProps) {
  const goToResearch = () => onNavigate("research");

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <EvidenceReferencePanel investigation={investigation} onManage={goToResearch} />
      <div className="flex min-w-0 flex-col gap-8">
        <Field label="Analysis notes" hint="Where do your sources agree or differ? What stands out?">
          {(props) => (
            <Textarea
              {...props}
              rows={8}
              value={investigation.analysisNotes}
              onChange={(event) => actions.setText("analysisNotes", event.target.value)}
            />
          )}
        </Field>
        <ClaimList
          section="analysis"
          investigation={investigation}
          actions={actions}
          title="Key points"
          description="Link each one to the evidence behind it."
          placeholder="Something the evidence suggests…"
          onGoToResearch={goToResearch}
        />
      </div>
    </div>
  );
}
