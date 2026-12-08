"use client";

/**
 * The daily puzzle page. Today's date is read once, when the page opens, on
 * this device's own calendar, so the puzzle never changes mid-game at
 * midnight. ?date= or ?puzzle= opens a past puzzle as practice, and
 * today's as today's (a shared result links its own date). A puzzle dated
 * after this device's today is never shown, even when a link from a time
 * zone ahead asks for it: the page says it opens later and shows today's.
 * With no puzzle for today, the practice archive is shown. A half-played
 * puzzle carries on where it was left (resumable-game.tsx).
 */
import { CalendarDays } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { puzzleSummary } from "@/domain/daily/card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { daysBetween, formatLongDateKey, localDateKey, type DateKey } from "@/domain/daily/date";
import { dailyDraftId } from "@/domain/daily/drafts";
import { keepGoing, type StepSummary } from "@/domain/daily/keep-going";
import { puzzleResult, type DailyResult, type ResultDetail } from "@/domain/daily/results";
import { pastPuzzles, puzzleForDate, puzzleNumber, requestedDate } from "@/domain/daily/rotation";
import { DAILY_TYPE_LABELS, type DailyPuzzle, type DailySchedule } from "@/domain/daily/schema";
import { milestoneToday, puzzleDays } from "@/domain/daily/streak";
import { usePreferences } from "@/lib/preferences";
import { connectHref, dailyHistoryHref } from "@/lib/routes";
import { useDailyResults } from "@/persistence/study-hooks";
import { toStorageError } from "@/persistence/storage-errors";
import { saveDailyResult } from "./daily-storage";
import { useToday } from "./use-today";
import { PuzzleList } from "./history-view";
import { ResumableGame } from "./resumable-game";
import { ResultView } from "./result-view";

export interface DailyViewProps {
  puzzles: DailyPuzzle[];
  schedule: Pick<DailySchedule, "startDate">;
  steps: StepSummary[];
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
  // The test site opens upcoming puzzles too (as practice), so they can be tried before their day.
  const asked = { date: params.get("date"), puzzle: params.get("puzzle") };
  const preview = (asked.date || asked.puzzle) && window.location.hostname.startsWith("gospellabs-test.");
  const { date, later } = requestedDate(puzzles, preview ? (puzzles.at(-1)?.date ?? today) : today, asked);
  const stored = results.status === "ready" ? results.value.records : [];
  return (
    <DailyFor
      later={later}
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
  /** A date after today that a link asked for: said, never shown. */
  later?: DateKey;
  today: DateKey;
  results: DailyResult[];
  showStreak: boolean;
  storageError?: string;
  /** True from the first move until the puzzle ends, so the page keeps this date meanwhile. */
  onBusy: (busy: boolean) => void;
}

function DailyFor({ date, later, today, puzzles, schedule, steps, results, showStreak, storageError, onBusy }: DailyForProps) {
  const [practice, setPractice] = useState<{ round: number; detail?: ResultDetail }>({ round: 0 });
  const [justSaved, setJustSaved] = useState<DailyResult | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isToday = date === today;
  const puzzle = puzzleForDate(puzzles, date);
  const number = puzzleNumber(schedule, date);
  const hasPuzzle = puzzleDays(puzzles);
  const notYet = later && <OpensLater date={later} today={today} showingToday={!!puzzle} />;

  if (!puzzle) return <NoPuzzleToday puzzles={puzzles} today={today} results={results} showStreak={showStreak} notice={notYet} />;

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
    <header className="flex flex-col gap-1 border-b-2 border-fg pb-3">
      <p className="kicker text-muted">
        {isToday ? "Today’s puzzle" : "Practice"}
        {number && ` · #${number}`}
        <span aria-hidden className="mx-1.5">
          ·
        </span>
        {formatLongDateKey(date)}
      </p>
      {/* The puzzle's name, highlighted in its type's tint, like a puzzle page's heading marked up in pen. */}
      <h1 data-puzzle-type={puzzle.type} className="mt-1 font-serif text-[2.125rem] leading-[2.5rem] font-bold tracking-[-0.015em] text-fg lg:text-[2.5rem] lg:leading-[3rem]">
        <span className="marker [--marker:var(--puzzle)] [--marker-strength:30%]">{DAILY_TYPE_LABELS[puzzle.type]}</span>
      </h1>
      <p className="text-base text-muted">{puzzle.title}</p>
    </header>
  );

  const showResult = (detail: ResultDetail, mode: "today" | "practice", onPlayAgain?: () => void) => (
    <div className="flex flex-col gap-8">
      {notYet}
      {header}
      {saveError && (
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-fg">
          Today’s result couldn’t be saved on this device. {saveError}
        </p>
      )}
      <ResultView
        // Just finished here: focus moves to the answer, so keyboard and screen-reader users aren't left on a removed button.
        focusHeading={!!justSaved || !!practice.detail}
        puzzle={puzzle}
        detail={detail}
        number={number}
        mode={mode}
        today={today}
        results={results}
        hasPuzzle={hasPuzzle}
        showStreak={showStreak}
        milestone={mode === "today" ? milestoneToday(justSaved && !results.some((r) => r.date === date) ? [...results, justSaved] : results, today, hasPuzzle) : null}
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

  return (
    <div className="flex flex-col gap-6">
      {notYet}
      {header}
      {!isToday && <p className="border-l-2 border-line-strong pl-3 text-sm text-muted">{showStreak ? "Practice doesn’t change your streak." : "Play it as often as you like."}</p>}
      {storageError && isToday && (
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-fg">
          Your past results couldn’t be loaded, so today’s may not be saved. {storageError}
        </p>
      )}
      <ResumableGame
        key={practice.round}
        // One draft per date: today's, or a past date's practice. Only today's ever becomes a result.
        draftId={dailyDraftId(date)}
        kind="daily"
        date={date}
        // Today's draft goes with its result, in one transaction (recordDailyResult), so it's kept if that fails.
        clearOnFinish={!isToday}
        fresh={practice.round > 0}
        puzzle={puzzle}
        confirmReveal={isToday}
        onMove={() => onBusy(true)}
        onFinish={(detail, startedAt) => finish(detail, puzzleResult({ puzzle, date, startedAt, completedAt: new Date() }, detail))}
      />
    </div>
  );
}

/** A link asked for a puzzle after this device's today (sent from a time zone ahead): it isn't shown yet. */
function OpensLater({ date, today, showingToday }: { date: DateKey; today: DateKey; showingToday: boolean }) {
  return (
    <p data-opens-later className="sticky-note p-4 text-sm">
      {daysBetween(today, date) === 1 ? "This puzzle opens tomorrow." : `This puzzle opens on ${formatLongDateKey(date)}.`}
      {showingToday && " Here’s today’s."}
    </p>
  );
}

/** No puzzle for today: the practice archive, never a blank page. */
function NoPuzzleToday({
  puzzles,
  today,
  results,
  showStreak,
  notice,
}: {
  puzzles: DailyPuzzle[];
  today: DateKey;
  results: DailyResult[];
  showStreak: boolean;
  notice?: ReactNode;
}) {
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
      {notice}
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
