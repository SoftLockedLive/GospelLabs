"use client";

/**
 * Now, for the daily puzzle's screens, or null while the static page renders and hydrates. Unlike
 * useClientDate (fixed for the life of the page), it moves on when the app is shown or focused again on
 * a new calendar date (an installed app resumed the next morning), so Home and /daily never sit on
 * yesterday's puzzle. It never changes while the page is in front of the learner, and a game in
 * progress keeps its own date (see DailyView).
 */
import { useSyncExternalStore } from "react";
import { localDateKey } from "@/domain/daily/date";

let current: Date | null = null;
const listeners = new Set<() => void>();

function refresh() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  const now = new Date();
  if (current && localDateKey(now) === localDateKey(current)) return;
  current = now;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    }
  };
}

export function useToday(): Date | null {
  return useSyncExternalStore(
    subscribe,
    () => (current ??= new Date()),
    () => null,
  );
}
