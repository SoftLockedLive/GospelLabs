"use client";

/**
 * The game for a puzzle of any type, shared by the daily puzzle page and puzzle packs. Each game reports how it
 * went as a ResultDetail: what the result screen shows, and what today's result stores.
 */
import type { ConnectionsState } from "@/domain/daily/connections";
import type { PuzzleProgress } from "@/domain/daily/drafts";
import { connectionsDetail, detectiveDetail, escapeDetail, whoAmIDetail, wordleDetail, type ResultDetail } from "@/domain/daily/results";
import type { EscapeState } from "@/domain/daily/escape-room";
import type { Puzzle } from "@/domain/daily/schema";
import type { DetectiveState } from "@/domain/daily/verse-detective";
import type { WordleState } from "@/domain/daily/verse-wordle";
import type { WhoAmIState } from "@/domain/daily/who-am-i";
import { ConnectionsGame } from "./connections-game";
import { EscapeRoomGame } from "./escape-room-game";
import { VerseDetectiveGame } from "./verse-detective-game";
import { VerseWordleGame } from "./verse-wordle-game";
import { WhoAmIGame } from "./who-am-i-game";

export interface PuzzleGameProps {
  puzzle: Puzzle;
  onFinish: (detail: ResultDetail) => void;
  /** Today's puzzle: "Show me the answer" asks once more, since it ends the day's puzzle. */
  confirmReveal?: boolean;
  /** Called on every move, so the page can keep this puzzle's date. */
  onMove?: () => void;
  /** A half-played game to carry on from (4.6): checked against this puzzle by restoreProgress. */
  initial?: PuzzleProgress;
  /** The game's state after every move that changed it, while it's still going: saved as a draft. */
  onProgress?: (state: PuzzleProgress) => void;
}

/** A short tap of the phone on a solve, where it can (never with motion turned off). */
function celebrate() {
  try {
    if (document.documentElement.dataset.motion === "off") return;
    navigator.vibrate?.(10);
  } catch {
    // Not supported, or blocked: the result screen is the moment.
  }
}

/** Every game sits in its type's tint (data-puzzle-type), for its tiles' bases and marks. */
export function PuzzleGame(props: PuzzleGameProps) {
  return (
    <div data-puzzle-type={props.puzzle.type} className="contents">
      <Game {...props} />
    </div>
  );
}

function Game({ puzzle, onFinish: report, confirmReveal, onMove, initial, onProgress }: PuzzleGameProps) {
  const shared = { confirmReveal, onMove, onProgress };
  const onFinish = (detail: ResultDetail) => {
    if (detail.outcome === "solved") celebrate();
    report(detail);
  };
  switch (puzzle.type) {
    case "who-am-i":
      return (
        <WhoAmIGame
          {...shared}
          puzzle={puzzle}
          initialState={initial as WhoAmIState | undefined}
          onFinish={(state, outcome) => onFinish(whoAmIDetail(puzzle, state, outcome))}
        />
      );
    case "verse-wordle":
      return (
        <VerseWordleGame
          {...shared}
          puzzle={puzzle}
          initialState={initial as WordleState | undefined}
          onFinish={(state, outcome) => onFinish(wordleDetail(puzzle.answer.word, state, outcome))}
        />
      );
    case "verse-detective":
      return (
        <VerseDetectiveGame
          {...shared}
          puzzle={puzzle}
          initialState={initial as DetectiveState | undefined}
          onFinish={(state, outcome) => onFinish(detectiveDetail(puzzle, state, outcome))}
        />
      );
    case "connections":
      return <ConnectionsGame {...shared} puzzle={puzzle} initialState={initial as ConnectionsState | undefined} onFinish={(state, outcome) => onFinish(connectionsDetail(state, outcome))} />;
    case "escape-room":
      return <EscapeRoomGame {...shared} puzzle={puzzle} initialState={initial as EscapeState | undefined} onFinish={(state, outcome) => onFinish(escapeDetail(puzzle, state, outcome))} />;
  }
}
