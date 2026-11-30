"use client";

/**
 * Reports a game's state after every move that changed it (not the state it opened with, and never a
 * finished one), so the page can save a draft and a reload carries on from there (4.6).
 */
import { useEffect, useRef } from "react";

export function useReportProgress<T extends { outcome?: unknown }>(state: T, onProgress?: (state: T) => void) {
  const reported = useRef(state);
  useEffect(() => {
    if (state === reported.current) return;
    reported.current = state;
    if (!state.outcome) onProgress?.(state);
  }, [state, onProgress]);
}
