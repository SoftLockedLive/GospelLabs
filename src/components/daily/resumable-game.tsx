"use client";

/**
 * A puzzle game that carries on where it was left (4.6). It reads the puzzle's draft once, when it opens, and
 * starts from it if the draft still fits this puzzle; after every move it saves the game's state as the draft;
 * when the game ends the draft is deleted (by the caller for today's daily puzzle, whose result and draft go in
 * one transaction). Saving a draft is best effort: if storage fails, the game simply plays on without it.
 * A draft never writes a result: only finishing does, and only the caller decides whether a result is saved.
 */
import { useEffect, useState } from "react";
import { puzzleDraft, restoreProgress, type PuzzleDraft, type PuzzleProgress } from "@/domain/daily/drafts";
import type { DateKey } from "@/domain/daily/date";
import type { ResultDetail } from "@/domain/daily/results";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { getStudyRepository } from "@/persistence/client";
import { PuzzleGame, type PuzzleGameProps } from "./puzzle-game";

export interface ResumableGameProps extends Omit<PuzzleGameProps, "initial" | "onProgress" | "onFinish"> {
  draftId: string;
  kind: PuzzleDraft["kind"];
  /** Daily drafts: the puzzle's date. */
  date?: DateKey;
  /** The game ended. `startedAt` is when it was first opened, before any reload. */
  onFinish: (detail: ResultDetail, startedAt: Date) => void;
  /** False when the caller deletes the draft itself (today's result does, with the result). */
  clearOnFinish?: boolean;
  /** A new round (Play again): start fresh, and delete any draft left for it. */
  fresh?: boolean;
}

interface Opened {
  initial?: PuzzleProgress;
  startedAt: Date;
}

const ignore = () => {};

export function ResumableGame({ draftId, kind, date, onFinish, clearOnFinish = true, fresh = false, ...game }: ResumableGameProps) {
  const { puzzle } = game;
  const [opened, setOpened] = useState<Opened | null>(null);

  useEffect(() => {
    let active = true;
    const drafts = getStudyRepository().drafts;
    // A new round never carries on an old one: whatever draft is left goes before it starts.
    (fresh ? drafts.delete(draftId).then(() => undefined) : drafts.get(draftId))
      .then(
        (draft) => {
          if (!active) return;
          const initial = restoreProgress(puzzle, draft);
          setOpened({ initial, startedAt: initial && draft ? new Date(draft.startedAt) : new Date() });
        },
        // Storage unavailable: play without resuming.
        () => active && setOpened({ startedAt: new Date() }),
      );
    return () => {
      active = false;
    };
  }, [draftId, puzzle, fresh]);

  if (!opened) {
    return (
      <div role="status" aria-label="Loading the puzzle" className="flex flex-col gap-4">
        <SkeletonText lines={3} />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  return (
    <PuzzleGame
      {...game}
      initial={opened.initial}
      onProgress={(state) => {
        getStudyRepository()
          .drafts.save(puzzleDraft({ id: draftId, kind, date, puzzle, startedAt: opened.startedAt, now: new Date(), state }))
          .catch(ignore);
      }}
      onFinish={(detail) => {
        if (!clearOnFinish) {
          onFinish(detail, opened.startedAt);
          return;
        }
        // The draft is gone before the result shows, so Play again (or a reload) never finds it.
        getStudyRepository()
          .drafts.delete(draftId)
          .catch(ignore)
          .then(() => onFinish(detail, opened.startedAt));
      }}
    />
  );
}
