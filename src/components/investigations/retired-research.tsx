"use client";

/**
 * What My research's old pages show since it was retired in 4.2 (/library, /investigations/new,
 * /investigations/view): a short notice and, only if this device has saved research, a way to export it.
 * Saved research is never deleted: it stays in the `investigations` table, in every backup, and still imports.
 */
import { Download } from "lucide-react";
import { useState } from "react";
import { exportAllData } from "@/components/settings/export-backup";
import { Button, ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { personalStudyHref } from "@/lib/routes";
import { useInvestigationList } from "@/persistence/hooks";
import { toStorageError } from "@/persistence/storage-errors";

type ExportState = { kind: "idle" | "exporting" | "done" } | { kind: "error"; message: string };

export function RetiredResearch() {
  const list = useInvestigationList();
  const [state, setState] = useState<ExportState>({ kind: "idle" });
  const saved = list.status === "ready" ? list.value.investigations.length + list.value.unreadable : 0;

  async function exportResearch() {
    setState({ kind: "exporting" });
    try {
      await exportAllData();
      setState({ kind: "done" });
    } catch (cause) {
      setState({ kind: "error", message: toStorageError(cause).message });
    }
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader title="My research was retired" description="Try Personal Study instead." />

      {saved > 0 && (
        <section aria-labelledby="old-research" className="flex flex-col gap-3 border-y border-line py-4">
          <h2 id="old-research" className="text-base font-semibold text-fg">
            Your old research is still saved here.
          </h2>
          <Button variant="secondary" className="self-start" onClick={() => void exportResearch()} disabled={state.kind === "exporting"}>
            <Download aria-hidden />
            {state.kind === "exporting" ? "Exporting…" : "Export your old research"}
          </Button>
          <p aria-live="polite" className="text-sm">
            {state.kind === "done" && <span className="text-green">Saved to a backup file. Keep it somewhere safe.</span>}
            {state.kind === "error" && <span className="text-danger">It couldn&rsquo;t be exported. {state.message}</span>}
          </p>
        </section>
      )}

      <ButtonLink href={personalStudyHref()} className="self-start">
        Start Personal Study
      </ButtonLink>
    </div>
  );
}
