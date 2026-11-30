"use client";

/**
 * One Exploration record (4.4: a puzzle pack's or a case file's), loaded live from IndexedDB, changed in memory, and
 * autosaved, the way usePassageExploration keeps a passage's. Changes are allowed only once the stored record has
 * been read, so an existing record is never replaced by a fresh one while it loads or if it can't be read.
 */
import { useCallback, useRef, useState } from "react";
import type { Exploration } from "@/domain/study/user-data";
import { useSaver } from "@/components/study/player/use-saver";
import { getStudyRepository } from "@/persistence/client";
import { useExploration } from "@/persistence/study-hooks";

const writeExploration = (record: Exploration) => getStudyRepository().explorations.put(record);

/** Builds the next record from the latest one (undefined when there's none yet). */
export type ExplorationRecordChange = (exploration: Exploration | undefined, now: string) => Exploration;

export function useExplorationRecord(id: string) {
  const stored = useExploration(id);
  const { saver, status } = useSaver(writeExploration);
  const [local, setLocal] = useState<Exploration | null>(null);
  const latest = useRef<Exploration | null>(null);

  const storedValue = stored.status === "ready" ? stored.value : undefined;
  const exploration = local ?? storedValue;
  const ready = stored.status === "ready";

  /** Applies a change and schedules its save. Returns false, changing nothing, while changes aren't possible. */
  const update = useCallback(
    (change: ExplorationRecordChange, options: { immediate?: boolean } = {}): boolean => {
      if (!ready) return false;
      const now = new Date().toISOString();
      const next = change(latest.current ?? storedValue, now);
      latest.current = next;
      setLocal(next);
      saver.update(next, options);
      return true;
    },
    [ready, saver, storedValue],
  );

  const flush = useCallback(() => saver.flush(), [saver]);

  return {
    exploration,
    ready,
    loadError: stored.status === "error" ? stored.error.message : null,
    reload: stored.retry,
    status,
    update,
    flush,
    retry: () => void saver.retry(),
  };
}
