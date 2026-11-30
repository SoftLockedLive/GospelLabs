"use client";

/**
 * The daily puzzle page. Today's date is read once, when the page opens, on
 * this device's own calendar, so the puzzle never changes mid-game at
 * midnight. ?date= or ?puzzle= opens a past puzzle as practice (never a
 * future one). With no puzzle for today, the practice archive is shown.
 */
import { CalendarDays } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { puzzleSummary } from "@/domain/daily/card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { daysBetween, formatLongDateKey, isDateKey, localDateKey, type DateKey } from "@/domain/daily/date";
import { keepGoing, type StepSummary } from "@/domain/daily/keep-going";
import { whoAmIResult, wordleResult, type DailyResult } from "@/domain/daily/results";
import { pastPuzzles, puzzleForDate, puzzleNumber } from "@/domain/daily/rotation";
import { DAILY_TYPE_LABELS, type DailyPuzzle, type DailySchedule } from "@/domain/daily/schema";
import { milestoneToday } from "@/domain/daily/streak";
import { markGuess, encodeMarks } from "@/domain/daily/verse-wordle";
import { usePreferences } from "@/lib/preferences";
import { connectHref, dailyHistoryHref } from "@/lib/routes";
import { useDailyResults } from "@/persistence/study-hooks";
import { toStorageError } from "@/persistence/storage-errors";
import { saveDailyResult } from "./daily-storage";
import { useToday } from "./use-today";
import { PuzzleList } from "./history-view";
import { ResultView, type ResultDetail } from "./result-view";
import { VerseWordleGame } from "./verse-wordle-game";
import { WhoAmIGame } from "./who-am-i-game";

export interface DailyViewProps {
  puzzles: DailyPuzzle[];
  schedule: Pick<DailySchedule, "startDate">;
  steps: StepSummary[];
}

/** Which date the page is for: a past date asked for by ?date= or ?puzzle=, else today. */
function targetDate(puzzles: readonly DailyPuzzle[], today: DateKey, params: URLSearchParams): DateKey {
  const asked = params.get("date") ?? puzzles.find((puzzle) => puzzle.id === params.get("puzzle"))?.date ?? null;
  return asked && isDateKey(asked) && daysBetween(asked, today) > 0 ? asked : today;
}

export function DailyView({ puzzles, schedule, steps }: DailyViewProps) {
  const now = useToday();
  const params = useSearchParams();
  const results = useDailyResults();
  const { hideStreak } = usePreferences();
  // Today's date moves on when the app is resumed on a new day, but never under a game in progress:
  // the date stays pinned from the first move until the puzzle ends.
  const fresh = now ? localDateKey(now) : null;
  const [pinned, setPinned] = useState<DateKey | null>(null);
  const [busy, setBusy] = useState(false);
  if (fresh && fresh !== pinned && (!busy || pinned === null)) setPinned(fresh);

  if (!fresh || results.status === "loading") return <DailyLoading />;
  const today = pinned ?? fresh;
  const date = targetDate(puzzles, today, params);
  const stored = results.status === "ready" ? results.value.records : [];
  return (
    <DailyFor
      // A new date (a link to another puzzle) starts fresh.
      key={date}
      date={date}
      today={today}
      puzzles={puzzles}
      schedule={schedule}
      steps={steps}
      results={stored}
      showStreak={!hideStreak}
      storageError={results.status === "error" ? results.error.message : undefined}
      onBusy={setBusy}
    />
  );
}

interface DailyForProps extends DailyViewProps {
  date: DateKey;
  today: DateKey;
  results: DailyResult[];
  showStreak: boolean;
  storageError?: string;
  /** True from the first move until the puzzle ends, so the page keeps this date meanwhile. */
  onBusy: (busy: boolean) => void;
}

function DailyFor({ date, today, puzzles, schedule, steps, results, showStreak, storageError, onBusy }: DailyForProps) {
  const [startedAt] = useState(() => new Date());
  const [practice, setPractice] = useState<{ round: number; detail?: ResultDetail }>({ round: 0 });
  const [justSaved, setJustSaved] = useState<DailyResult | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isToday = date === today;
  const puzzle = puzzleForDate(puzzles, date);
  const number = puzzleNumber(schedule, date);

  if (!puzzle) return <NoPuzzleToday puzzles={puzzles} today={today} results={results} showStreak={showStreak} />;

  const stored = justSaved ?? results.find((result) => result.date === date);
  const next = keepGoing(puzzle, steps);

  function finish(detail: ResultDetail, record: DailyResult) {
    onBusy(false);
    if (!isToday) {
      setPractice((current) => ({ ...current, detail }));
      return;
    }
    saveDailyResult(record).then(setJustSaved, (error: unknown) => {
      setSaveError(toStorageError(error).message);
      setPractice((current) => ({ ...current, detail }));
    });
  }

  const header = (
    <header className="flex flex-col gap-1">
      <p className="kicker text-muted">
        {isToday ? "Today’s puzzle" : "Practice"}
        {number && ` · #${number}`}
        <span aria-hidden className="mx-1.5">
          ·
        </span>
        {formatLongDateKey(date)}
      </p>
      <h1 className="text-title text-fg">{DAILY_TYPE_LABELS[puzzle.type]}</h1>
      <p className="text-base text-muted">{puzzle.title}</p>
    </header>
  );

  const showResult = (detail: ResultDetail, mode: "today" | "practice", onPlayAgain?: () => void) => (
    <div className="flex flex-col gap-8">
      {header}
      {saveError && (
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-fg">
          Today’s result couldn’t be saved on this device. {saveError}
        </p>
      )}
      <ResultView
        puzzle={puzzle}
        detail={detail}
        number={number}
        mode={mode}
        today={today}
        results={results}
        showStreak={showStreak}
        milestone={mode === "today" ? milestoneToday(justSaved && !results.some((r) => r.date === date) ? [...results, justSaved] : results, today) : null}
        next={next}
        onPlayAgain={onPlayAgain}
      />
    </div>
  );

  // Today, already finished: the result, as it was saved.
  if (isToday && stored) return showResult(stored, "today");
  // A practice round (or today's, if it couldn't be saved) just finished.
  if (practice.detail) return showResult(practice.detail, isToday ? "today" : "practice", () => setPractice((current) => ({ round: current.round + 1 })));
  // A past day that was played on the day: its result, with practice offered.
  if (!isToday && stored && practice.round === 0) return showResult(stored, "practice", () => setPractice({ round: 1 }));

  const input = { puzzle, date, startedAt, completedAt: new Date() };
  return (
    <div className="flex flex-col gap-6">
      {header}
      {!isToday && <p className="border-l-2 border-line-strong pl-3 text-sm text-muted">{showStreak ? "Practice doesn’t change your streak." : "Play it as often as you like."}</p>}
      {storageError && isToday && (
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-fg">
          Your past results couldn’t be loaded, so today’s may not be saved. {storageError}
        </p>
      )}
      {puzzle.type === "who-am-i" ? (
        <WhoAmIGame
          key={practice.round}
          puzzle={puzzle}
          confirmReveal={isToday}
          onMove={() => onBusy(true)}
          onFinish={(state, outcome) => {
            const record = whoAmIResult({ ...input, completedAt: new Date() }, state, outcome);
            finish({ outcome, cluesUsed: record.cluesUsed, clueCount: record.clueCount }, record);
          }}
        />
      ) : (
        <VerseWordleGame
          key={practice.round}
          puzzle={puzzle}
          confirmReveal={isToday}
          onMove={() => onBusy(true)}
          onFinish={(state, outcome) => {
            const record = wordleResult({ ...input, completedAt: new Date() }, state, outcome);
            finish({ outcome, guesses: state.guesses, marks: state.guesses.map((guess) => encodeMarks(markGuess(guess, puzzle.answer.word))) }, record);
          }}
        />
      )}
    </div>
  );
}

/** No puzzle for today: the practice archive, never a blank page. */
function NoPuzzleToday({ puzzles, today, results, showStreak }: { puzzles: DailyPuzzle[]; today: DateKey; results: DailyResult[]; showStreak: boolean }) {
  const past = pastPuzzles(puzzles, today);
  if (past.length === 0) {
    const first = puzzles[0];
    return (
      <EmptyState
        icon={CalendarDays}
        headingLevel={1}
        title="The first puzzle is coming"
        description={first ? `It opens on ${formatLongDateKey(first.date)}.` : "Puzzles are still being written."}
        action={<ButtonLink href={connectHref()} variant="secondary">Try Connect with Christ</ButtonLink>}
      />
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="kicker text-muted">{formatLongDateKey(today)}</p>
        <h1 className="text-title text-fg">No new puzzle today</h1>
        <p className="text-base text-muted">Play one from before.{showStreak && " Practice doesn’t change your streak."}</p>
      </header>
      <PuzzleList puzzles={past.map(puzzleSummary)} results={results} />
      <ButtonLink href={dailyHistoryHref()} variant="link" className="self-start px-0">
        All past puzzles
      </ButtonLink>
    </div>
  );
}

export function DailyLoading() {
  return (
    <div role="status" aria-label="Loading today’s puzzle" className="flex flex-col gap-4">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-9 w-56" />
      <SkeletonText lines={4} />
    </div>
  );
}
