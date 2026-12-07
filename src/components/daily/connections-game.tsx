"use client";

/**
 * Groups of three (type id "connections", 4.5): nine tiles in a 3×3 grid. Pick three that belong together and
 * check them; a group found opens with its verse. Up to three mistakes. The tiles are chunky tiles on a base in
 * the type's tint (globals.css); a picked tile is pressed in and outlined in the accent with a check, a found
 * group a plain row with its verse. Every state has a shape or an icon and words for screen readers too.
 */
import { Check } from "lucide-react";
import { useRef, useState } from "react";
import { VerseText } from "@/components/study/shared/source-card";
import { Button } from "@/components/ui/button";
import { checkGroup, groupById, MAX_MISTAKES, mistakes, revealConnections, startConnections, tilesLeft, type ConnectionsState } from "@/domain/daily/connections";
import { CONNECTIONS_SHAPE, type ConnectionsPuzzle } from "@/domain/daily/schema";
import type { PuzzleOutcome } from "@/domain/daily/who-am-i";
import { MistakeMarks } from "./marks";
import { RevealButton } from "./reveal-button";
import { shake } from "@/lib/shake";
import { useReportProgress } from "./use-progress";

interface ConnectionsGameProps {
  puzzle: ConnectionsPuzzle;
  onFinish: (state: ConnectionsState, outcome: PuzzleOutcome) => void;
  /** Today's puzzle: "Show me the answer" asks once more, since it ends the day's puzzle. */
  confirmReveal?: boolean;
  /** Called on every move, so the page can keep this puzzle's date. */
  onMove?: () => void;
  /** Where a half-played game stood (4.6): it carries on from here. */
  initialState?: ConnectionsState;
  /** Called with the state after every move that changed it, while the game is still going. */
  onProgress?: (state: ConnectionsState) => void;
}

export function ConnectionsGame({ puzzle, onFinish, confirmReveal = false, onMove, initialState, onProgress }: ConnectionsGameProps) {
  const [state, setState] = useState<ConnectionsState>(() => initialState ?? startConnections());
  useReportProgress(state, onProgress);
  const [picked, setPicked] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const finished = useRef(false);
  const board = useRef<HTMLUListElement>(null);
  const sources = new Map(puzzle.sources.map((source) => [source.id, source]));
  const tiles = tilesLeft(puzzle, state);
  const made = mistakes(state);
  const full = picked.length === CONNECTIONS_SHAPE.size;

  function finish(next: ConnectionsState) {
    if (finished.current || !next.outcome) return;
    finished.current = true;
    onFinish(next, next.outcome);
  }

  function toggle(tileId: string) {
    if (state.outcome) return;
    onMove?.();
    setMessage("");
    if (!picked.includes(tileId) && full) {
      setMessage("Three are picked. Check them, or tap one to unpick it.");
      return;
    }
    setPicked((current) => (current.includes(tileId) ? current.filter((id) => id !== tileId) : [...current, tileId]));
  }

  function check() {
    const result = checkGroup(puzzle, state, picked);
    if (!result.ok) {
      setMessage(result.reason === "repeated" ? "You’ve tried those three." : result.reason === "size" ? "Pick three." : "");
      return;
    }
    onMove?.();
    setState(result.state);
    setPicked([]);
    const label = (id?: string) => (id ? groupById(puzzle, id)?.label : undefined);
    if (result.group) {
      const last = label(result.last);
      setMessage(last ? `Found: ${label(result.group)}. The last three are ${last}.` : `Found: ${label(result.group)}.`);
    } else if (result.state.outcome) {
      setMessage("Not a group. That was the last mistake, so here are the groups.");
    } else {
      // "No": the three picked tiles shake their heads.
      board.current?.querySelectorAll('[aria-pressed="true"]').forEach((tile) => shake(tile));
      const left = MAX_MISTAKES - mistakes(result.state);
      setMessage(`${result.near ? "Not a group, but two of them go together." : "Not a group."} ${left === 1 ? "One mistake left." : `${left} mistakes left.`}`);
    }
    finish(result.state);
  }

  return (
    <div className="flex flex-col gap-6">
      {tiles.length > 0 && (
        <section aria-labelledby="tiles-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="tiles-heading" className="text-heading text-fg">
              Find three groups of three
            </h2>
            <MistakeMarks used={made} total={MAX_MISTAKES} label={made === 0 ? `No mistakes yet, ${MAX_MISTAKES} allowed` : `${made} ${made === 1 ? "mistake" : "mistakes"} made, ${MAX_MISTAKES} allowed`} />
          </div>
          <ul ref={board} aria-label="Tiles" className="grid grid-cols-3 gap-2">
            {tiles.map((tile) => {
              const on = picked.includes(tile.id);
              return (
                <li key={tile.id} className="flex">
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={!!state.outcome}
                    onClick={() => toggle(tile.id)}
                    className="tile w-full"
                  >
                    <span className="tile-face min-h-18 justify-center px-1 py-2 text-center text-[0.9375rem] leading-tight font-semibold [overflow-wrap:anywhere] sm:min-h-22 sm:text-base">
                      {tile.text}
                      {on && <Check aria-hidden className="absolute top-1 right-1 size-3.5 text-accent" strokeWidth={3} />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted">
            {picked.length === 0 ? "Tap three, then Check." : `${picked.length} of 3 picked`}
          </p>
        </section>
      )}

      <p aria-live="polite" className="min-h-6 text-[0.9375rem] font-medium text-fg">
        {message}
      </p>

      {!state.outcome && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={check} disabled={!full}>
            Check
          </Button>
          <Button variant="ghost" onClick={() => setPicked([])} disabled={picked.length === 0}>
            Clear
          </Button>
          <RevealButton
            confirm={confirmReveal}
            className="ml-auto"
            onReveal={() => {
              const next = revealConnections(puzzle, state);
              setState(next);
              setPicked([]);
              finish(next);
            }}
          />
        </div>
      )}
      {/* Found groups go under the tiles, so the tiles never move down the screen as groups are found. */}
      {state.found.length > 0 && (
        <section aria-labelledby="found-heading" className="flex flex-col gap-3">
          <h2 id="found-heading" className="kicker text-muted">
            Groups found
          </h2>
          <ol className="flex flex-col divide-y divide-line border-y border-line">
            {state.found.map((id) => {
              const group = groupById(puzzle, id);
              const source = group && sources.get(group.sourceId);
              if (!group) return null;
              const words = group.tileIds.map((tileId) => puzzle.content.tiles.find((tile) => tile.id === tileId)?.text ?? "");
              return (
                <li key={id} className="motion-success flex flex-col gap-2 py-4">
                  <p className="flex items-start gap-2 font-semibold text-fg">
                    <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-puzzle" strokeWidth={2.75} />
                    <span>
                      {group.label}
                      <span className="block font-normal text-muted">{words.join(" · ")}</span>
                    </span>
                  </p>
                  {source && (
                    <div className="flex flex-col gap-1 pl-7">
                      <p className="scripture-caps text-muted">{source.label}</p>
                      <VerseText source={source} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

    </div>
  );
}
