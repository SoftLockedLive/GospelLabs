/** Builds the Journal's place titles from the content registry. Server pages only: it reads all study content. */
import { stepKey } from "@/domain/study/user-data";
import { listAttributes, listCaseFiles, listConnectSessions, listInvestigations, listPassages } from "@/lib/study-content";
import type { JournalPlacesData } from "./journal-places";

export function journalPlacesData(): JournalPlacesData {
  const investigations = listInvestigations();
  return {
    titles: {
      investigation: Object.fromEntries(investigations.map(({ id, title }) => [id, title])),
      passage: Object.fromEntries(listPassages().map(({ id, title }) => [id, title])),
      attribute: Object.fromEntries(listAttributes().map(({ id, name }) => [id, name])),
      connect: Object.fromEntries(listConnectSessions().map(({ id, title }) => [id, title])),
      // A daily puzzle's card names it (its title would give the answer away before it's played).
      daily: {},
      "pack-puzzle": {},
      "case-file": Object.fromEntries(listCaseFiles().map(({ id, title }) => [id, title])),
    },
    steps: Object.fromEntries(
      investigations.map((investigation) => [
        investigation.id,
        Object.fromEntries([
          // Steps taken off the path keep their titles, so notes written there keep their heading.
          ...investigation.retiredSteps.map((step) => [stepKey(step.id), step.title]),
          ...investigation.steps.map((step) => [stepKey(step.id), step.title]),
          ...investigation.branches.flatMap((branch) => branch.steps.map((step) => [stepKey(step.id, branch.id), step.title])),
        ]),
      ]),
    ),
  };
}
