"use client";

import { liveQuery } from "dexie";
import { useEffect, useState } from "react";
import { getRepository } from "./client";
import type { InvestigationList } from "./investigation-repository";
import { type StorageError, toStorageError } from "./storage-errors";

export type AsyncState<T> =
  | { status: "loading" }
  | { status: "ready"; value: T }
  | { status: "error"; error: StorageError };

const listInvestigations = () => getRepository().list();

/**
 * All stored investigations, kept up to date as they change, including
 * changes made in other tabs.
 */
export function useInvestigationList(): AsyncState<InvestigationList> {
  const [state, setState] = useState<AsyncState<InvestigationList>>({ status: "loading" });

  useEffect(() => {
    let active = true;
    const subscription = liveQuery(listInvestigations).subscribe({
      next: (value) => setState({ status: "ready", value }),
      error: (error: unknown) => setState({ status: "error", error: toStorageError(error) }),
    });
    // liveQuery never reports anything when IndexedDB is missing entirely, so
    // also load once directly: that surfaces the error instead of loading forever.
    listInvestigations().then(
      (value) => active && setState((current) => (current.status === "loading" ? { status: "ready", value } : current)),
      (error: unknown) => {
        if (!active) return;
        subscription.unsubscribe();
        setState({ status: "error", error: toStorageError(error) });
      },
    );
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return state;
}
