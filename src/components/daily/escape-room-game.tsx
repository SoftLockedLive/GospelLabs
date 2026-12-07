"use client";

/**
 * Escape room (4.10): look around a drawn room, read what's in it, and open its locks. Tapping a thing shows it
 * close up in the room's place; what you've looked at stays listed under it, so nothing has to be remembered.
 * A wrong try costs nothing, and each lock has hints that say more each time.
 */
import { ArrowLeft, Check, ChevronDown, ChevronUp, Lightbulb, Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { VerseText } from "@/components/study/shared/source-card";
import { Button } from "@/components/ui/button";
import { hintsTaken, lockSequence, revealEscape, startEscape, takeHint, tryLock, visibleObjects, type EscapeLock, type EscapeObject, type EscapeState } from "@/domain/daily/escape-room";
import type { EscapeRoomPuzzle } from "@/domain/daily/schema";
import type { PuzzleOutcome } from "@/domain/daily/who-am-i";
import { cn } from "@/lib/cn";
import { shake } from "@/lib/shake";
import { PropArt, SceneArt } from "./escape-scene";
import { RevealButton } from "./reveal-button";
import { useReportProgress } from "./use-progress";

interface EscapeRoomGameProps {
  puzzle: EscapeRoomPuzzle;
  onFinish: (state: EscapeState, outcome: PuzzleOutcome) => void;
  confirmReveal?: boolean;
  onMove?: () => void;
  initialState?: EscapeState;
  onProgress?: (state: EscapeState) => void;
}

const isClue = (object: EscapeObject) => !!(object.note || object.sourceId);

export function EscapeRoomGame({ puzzle, onFinish, confirmReveal = false, onMove, initialState, onProgress }: EscapeRoomGameProps) {
  const [state, setState] = useState<EscapeState>(() => initialState ?? startEscape());
  useReportProgress(state, onProgress);
  const [closeUp, setCloseUp] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const roomButtons = useRef(new Map<string, HTMLButtonElement>());
  const back = useRef<string | null>(null);
  const { objects, locks, scene, intro } = puzzle.content;
  const visible = visibleObjects(puzzle, state);
  const object = objects.find((item) => item.id === closeUp);
  const lock = object && locks.find((item) => item.id === object.lockId);
  const notes = seen.map((id) => objects.find((item) => item.id === id)).filter((item): item is EscapeObject => !!item && item.id !== closeUp && isClue(item));

  // Focus follows the close-up: to its heading when it opens, back to the thing when it closes.
  useEffect(() => {
    if (closeUp) {
      back.current = closeUp;
      heading.current?.focus({ preventScroll: true });
    } else if (back.current) roomButtons.current.get(back.current)?.focus({ preventScroll: true });
  }, [closeUp]);

  function look(id: string) {
    onMove?.();
    setCloseUp(id);
    setSeen((current) => (current.includes(id) ? current : [...current, id]));
  }

  function attempt(lockId: string, tried: string[]): boolean {
    onMove?.();
    const result = tryLock(puzzle, state, lockId, tried);
    setState(result.state);
    if (result.state.outcome) onFinish(result.state, result.state.outcome);
    return result.open;
  }

  return (
    <div className="flex flex-col gap-5">
      {object ? (
        <section aria-labelledby="close-up-heading" className="flex flex-col gap-4 rounded-xl border-2 border-line-strong p-4">
          <div className="flex items-center gap-3">
            <PropArt prop={object.prop} open={!!lock && state.opened.includes(lock.id)} className="size-14 shrink-0" />
            <h2 id="close-up-heading" ref={heading} tabIndex={-1} className="flex-1 text-heading text-fg outline-none">
              {object.label}
            </h2>
            <Button variant="secondary" onClick={() => setCloseUp(null)}>
              <ArrowLeft aria-hidden />
              Back
            </Button>
          </div>
          <Clue puzzle={puzzle} object={object} />
          {lock &&
            (state.opened.includes(lock.id) ? (
              <p role="status" className="motion-success flex items-start gap-2 text-lg font-semibold text-fg">
                <Check aria-hidden className="mt-1 size-5 shrink-0 text-green" strokeWidth={3} />
                {lock.opened}
              </p>
            ) : (
              <LockPanel key={lock.id} lock={lock} length={lockSequence(puzzle, lock.id).length} hints={hintsTaken(state, lock.id)} onTry={(tried) => attempt(lock.id, tried)} onHint={() => setState(takeHint(puzzle, state, lock.id))} />
            ))}
        </section>
      ) : (
        <>
          <p className="max-w-[34em] text-base leading-relaxed text-fg">{intro}</p>
          <ul aria-label="The room" className="relative aspect-[15/17] w-full max-w-lg overflow-hidden rounded-xl border-2 border-line-strong">
            <li aria-hidden className="contents">
              <SceneArt scene={scene} />
            </li>
            {visible.map((item) => {
              const open = !!item.lockId && state.opened.includes(item.lockId);
              return (
                <li key={item.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${item.x}%`, top: `${item.y}%` }}>
                  <button
                    type="button"
                    ref={(node) => {
                      if (node) roomButtons.current.set(item.id, node);
                      else roomButtons.current.delete(item.id);
                    }}
                    onClick={() => look(item.id)}
                    className={cn("motion-press flex w-24 flex-col items-center gap-1 rounded-lg p-1", item.after && !seen.includes(item.id) && "motion-success")}
                  >
                    <PropArt prop={item.prop} open={open} className="size-16 sm:size-20" />
                    <span className="inline-flex items-center gap-1 rounded-md bg-surface px-1.5 py-0.5 text-[0.8125rem] leading-tight font-semibold text-fg">
                      {item.lockId ? open ? <Check aria-hidden className="size-3.5 text-green" strokeWidth={3} /> : <Lock aria-hidden className="size-3.5" /> : null}
                      {item.label}
                      {item.lockId && <span className="sr-only">{open ? ", open" : ", locked"}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {notes.length > 0 && (
        <section aria-labelledby="notes-heading" className="flex flex-col gap-1">
          <h2 id="notes-heading" className="kicker text-muted">
            What you’ve found
          </h2>
          <ul className="flex flex-col divide-y divide-line border-y border-line">
            {notes.map((item) => (
              <li key={item.id} className="flex flex-col gap-1 py-3">
                <h3 className="font-semibold text-fg">{item.label}</h3>
                <Clue puzzle={puzzle} object={item} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <RevealButton
        confirm={confirmReveal}
        className="self-start"
        onReveal={() => {
          const next = revealEscape(state);
          setState(next);
          onFinish(next, "revealed");
        }}
      />
    </div>
  );
}

function Clue({ puzzle, object }: { puzzle: EscapeRoomPuzzle; object: EscapeObject }) {
  const source = puzzle.sources.find((item) => item.id === object.sourceId);
  return (
    <>
      {object.note && <p className="font-serif text-lg leading-relaxed whitespace-pre-line text-fg">{object.note}</p>}
      {source && (
        <div className="flex flex-col gap-1">
          <p className="scripture-caps text-muted">{source.label}</p>
          <VerseText source={source} />
        </div>
      )}
    </>
  );
}

interface LockPanelProps {
  lock: EscapeLock;
  length: number;
  hints: number;
  /** True when it opened. */
  onTry: (tried: string[]) => boolean;
  onHint: () => void;
}

function LockPanel({ lock, length, hints, onTry, onHint }: LockPanelProps) {
  const [values, setValues] = useState<string[]>(() => (lock.kind === "code" ? Array.from({ length }, () => "0") : []));
  const [message, setMessage] = useState("");
  const answer = useRef<HTMLDivElement>(null);
  const left = length - values.length;
  const change = (next: string[]) => {
    setMessage("");
    setValues(next);
  };
  return (
    <form
      className="flex flex-col gap-4 border-t border-line pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (onTry(values)) return;
        setMessage("It doesn’t open.");
        shake(answer.current);
      }}
    >
      <p className="text-base font-semibold text-fg">{lock.prompt}</p>
      <div ref={answer} className="flex flex-col gap-2 self-start w-full">
      {lock.kind === "code" && (
        <div role="group" aria-label="Code" className="flex gap-2">
          {values.map((value, i) => {
            const turn = (by: number) => change(values.map((item, j) => (j === i ? String((Number(item) + by + 10) % 10) : item)));
            return (
              <div key={i} className="flex flex-col items-center rounded-lg border-2 border-puzzle bg-surface">
                <button type="button" aria-label={`Digit ${i + 1} up`} onClick={() => turn(1)} className="flex size-12 items-center justify-center text-fg">
                  <ChevronUp aria-hidden className="size-6" />
                </button>
                <output aria-label={`Digit ${i + 1}`} className="text-3xl leading-none font-semibold text-fg tabular-nums">
                  {value}
                </output>
                <button type="button" aria-label={`Digit ${i + 1} down`} onClick={() => turn(-1)} className="flex size-12 items-center justify-center text-fg">
                  <ChevronDown aria-hidden className="size-6" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {lock.kind === "word" && (
        <input
          aria-label={`Word, ${length} letters`}
          value={values.join("")}
          onChange={(event) => change([...event.target.value.toLowerCase().replace(/[^a-z]/g, "").slice(0, length)])}
          placeholder={"·".repeat(length)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="h-14 w-full max-w-64 rounded-lg border-2 border-puzzle bg-surface text-center text-2xl font-semibold tracking-[0.35em] text-fg uppercase"
        />
      )}
      {lock.kind === "order" && (
        <ul className="flex flex-col gap-2">
          {(lock.items ?? []).map((item) => {
            const place = values.indexOf(item.id);
            return (
              <li key={item.id}>
                <button type="button" aria-pressed={place >= 0} onClick={() => change(place >= 0 ? values.filter((id) => id !== item.id) : [...values, item.id])} className="tile w-full">
                  <span className="tile-face min-h-12 gap-3 px-3 text-left font-semibold">
                    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-current text-sm">{place >= 0 ? place + 1 : ""}</span>
                    {item.text}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {/* Not ready yet: the button says what's missing instead of just going grey. */}
        <Button type="submit" disabled={left > 0}>
          {left <= 0 ? "Try it" : lock.kind === "order" ? `Pick ${left} more` : `${left} more ${left === 1 ? "letter" : "letters"}`}
        </Button>
        {hints < lock.hints.length && (
          <Button variant="secondary" onClick={onHint}>
            <Lightbulb aria-hidden />
            {hints === 0 ? "Hint" : "Another hint"}
          </Button>
        )}
        <p aria-live="polite" className="text-[0.9375rem] font-medium text-fg">
          {message}
        </p>
      </div>
      <ul aria-live="polite" aria-label="Hints" className="flex flex-col gap-2 text-base text-fg empty:hidden">
        {lock.hints.slice(0, hints).map((hint) => (
          <li key={hint} className="motion-reveal rounded-lg bg-surface-sunken p-3">
            {hint}
          </li>
        ))}
      </ul>
    </form>
  );
}
