"use client";

import { useEffect } from "react";
import { AUTH_STORAGE_KEY, readSession } from "@/sync/status";

/**
 * Starts account sync when this device is signed in, including when another tab signs in. Without a
 * sign-in it does nothing and loads nothing: the account client is only downloaded once it's needed.
 */
export function SyncBoot() {
  useEffect(() => {
    const start = () => {
      if (readSession()) void import("@/sync/account").then((account) => account.startSync());
    };
    start();
    const onStorage = (event: StorageEvent) => {
      if (event.key === AUTH_STORAGE_KEY) start();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}
