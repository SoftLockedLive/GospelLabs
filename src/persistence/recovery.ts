/**
 * Applies safety copies left by pages that closed before their last edits
 * were saved (see unsaved-copy.ts). Runs once per page, before the app reads
 * any investigation, so every screen and every export sees recovered edits.
 *
 * Each copy goes through the normal conflict-checked save, against the
 * version it was based on. If anything changed since (another tab saved, the
 * project was deleted, or a newer version of the app wrote it), the copy is
 * saved as a separate project, titled "… (recovered)", so neither version is
 * lost: My research's editor, where the user used to choose, was retired in
 * 4.2. A tab that's still open and saving the same edits is unaffected:
 * saving content identical to what's stored always succeeds.
 */
import { projectTitle, type Investigation } from "@/domain/investigation";
import { createId } from "@/lib/ids";
import { sameContent } from "./backup";
import type { InvestigationRepository } from "./investigation-repository";
import { dropUnsavedCopy, readUnsavedCopy, unsavedCopyIds, type CopyStore } from "./unsaved-copy";

/** The copy as a project of its own, beside the version it conflicted with. */
export function asRecoveredProject(investigation: Investigation, id: string = createId()): Investigation {
  return { ...investigation, id, title: `${projectTitle(investigation)} (recovered)` };
}

export async function recoverUnsavedCopies(repository: InvestigationRepository, { store }: { store?: CopyStore | null } = {}): Promise<void> {
  for (const id of unsavedCopyIds(store)) {
    const copy = readUnsavedCopy(id, store);
    if (!copy) continue;
    try {
      const current = await repository.get(id);
      // The page managed to save these edits after all.
      if (current.status === "found" && sameContent(current.investigation, copy.investigation)) {
        dropUnsavedCopy(id, store);
        continue;
      }
      const result = await repository.save(copy.investigation, copy.basedOn);
      if (result.ok) {
        dropUnsavedCopy(id, store);
        continue;
      }
      // Conflicted: keep both, the copy under a new id.
      const recovered = await repository.save(asRecoveredProject(copy.investigation), null);
      if (recovered.ok) dropUnsavedCopy(id, store);
    } catch {
      // Storage trouble: keep the copy and try again next time.
    }
  }
}
