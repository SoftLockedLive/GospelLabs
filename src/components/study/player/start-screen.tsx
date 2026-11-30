"use client";

/**
 * The opening of a guided investigation: the question and why it matters,
 * what learners asked, the primary question it rests on, and the choice of
 * difficulty. Resuming shows where the learner left off.
 * The one way in (Begin, or Resume) sits right under the question, with the
 * level beside it ("Easy, about 15 min. Change"); Change opens the difficulty
 * choice in place. Beginning or resuming saves the level as the learner's
 * preference, so the next study opens the same way. A finished study, or one
 * whose progress can't be read, has its setup further down instead.
 *
 * When the session is blocked, nothing here can replace the stored progress:
 * progress saved by a newer version is shown read-only with a reload, and
 * while the stored record can't be read the only way in is to study without
 * saving.
 */
import { ArrowRight, BookMarked, ChevronDown, CircleCheck, RotateCcw } from "lucide-react";
import { useId, useState } from "react";
import { BackLink } from "@/components/ui/back-link";
import { ArtImage } from "@/components/ui/art-image";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eyebrow } from "@/components/ui/page-header";
import type { StudyInvestigation } from "@/domain/study/content-schema";
import { findStep } from "@/domain/study/engine/path";
import { completionState } from "@/domain/study/engine/status";
import type { StudyProgress } from "@/domain/study/user-data";
import { artCredit, artFor } from "@/lib/art";
import {
  DIFFICULTIES,
  DIFFICULTY_DESCRIPTIONS,
  DIFFICULTY_LABELS,
  PRIMARY_QUESTION_TEXT,
  type Difficulty,
} from "@/domain/study/vocabulary";
import { formatDate } from "@/lib/format";
import { readPreferences, updatePreferences, type Preferences } from "@/lib/preferences";
import { investigateHref } from "@/lib/routes";
import { cn } from "@/lib/cn";
import { ChoiceCards } from "./choice-cards";
import { StorageNotice } from "./save-status";
import type { SessionBlock } from "./use-study-session";

/** Elder Corbridge's devotional, for the primary-question explanation (the page is titled "Stand Forever"; the URL slug is "stand-for-ever"). */
const STAND_FOR_EVER_URL = "https://speeches.byu.edu/talks/lawrence-e-corbridge/stand-for-ever/";

interface StartScreenProps {
  investigation: StudyInvestigation;
  progress: StudyProgress | null;
  preferences: Preferences;
  /** Why the progress can't be started or resumed as usual (see StudySession.blocked). */
  blocked?: SessionBlock | null;
  onStart: (settings: { difficulty: Difficulty }) => void;
  onRestart: () => void;
  onReview: () => void;
}

const reload = () => window.location.reload();

export function StartScreen({ investigation, progress, preferences, blocked = null, onStart, onRestart, onReview }: StartScreenProps) {
  // Choices default to the saved progress, else the learner's preferences (which load after hydration).
  const [difficultyChoice, setDifficulty] = useState<Difficulty | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [picking, setPicking] = useState(false);
  const pickerId = useId();
  const difficulty = difficultyChoice ?? progress?.difficulty ?? preferences.difficulty;
  const completion = progress ? completionState(investigation, progress) : null;
  const completed = !!progress?.completedAt;
  const commonQuestions = investigation.commonQuestions.slice(0, 3);
  const artwork = artFor(investigation.id);

  function begin() {
    // Looking back through a finished investigation, or studying without saving, isn't a choice about how to study next.
    if (!blocked && !completed) rememberDifficulty(difficulty);
    onStart({ difficulty });
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <BackLink href={investigateHref()} className="-mb-4">
        Guided studies
      </BackLink>

      {/* The painting is a cover, credited like a museum label. */}
      {artwork && (
        <figure className="motion-reveal -mx-5 sm:mx-0">
          <ArtImage use={investigation.id} priority sizes="(min-width: 48rem) 48rem, 100vw" className="w-full sm:rounded-xl" />
          <figcaption className="mt-2 px-5 text-[13px] leading-snug text-muted sm:px-0">{artCredit(artwork)}</figcaption>
        </figure>
      )}

      <header className="motion-reveal">
        <Eyebrow>{investigation.theme}</Eyebrow>
        <h1 tabIndex={-1} className="text-title mt-1 text-fg outline-none">
          {investigation.title}
        </h1>
        <p className="mt-3 font-serif text-xl leading-snug text-fg italic sm:text-2xl">{investigation.question}</p>
        <p className="measure mt-3 text-base leading-relaxed text-muted">{investigation.hook}</p>
      </header>

      {!completed && !blocked && (
        <section aria-label={progress ? "Continue" : "Begin"} className="motion-reveal flex flex-col gap-4 border-y border-line py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-base leading-relaxed text-fg">
              {`${DIFFICULTY_LABELS[difficulty]}, about ${investigation.estimatedMinutes} min.`}{" "}
              <button
                type="button"
                aria-expanded={picking}
                aria-controls={pickerId}
                onClick={() => setPicking((open) => !open)}
                className="inline-flex min-h-11 items-center rounded-md text-accent underline underline-offset-2 hover:text-accent-strong sm:min-h-0"
              >
                Change
                <span className="sr-only"> difficulty</span>
              </button>
            </p>
            <div className="flex flex-col gap-2 sm:flex-row-reverse sm:items-center">
              <Button size="lg" onClick={begin} className="w-full shrink-0 sm:w-auto">
                {progress && completion ? `Resume · step ${Math.min(completion.currentIndex + 1, completion.total)} of ${completion.total}` : "Begin"}
                <ArrowRight aria-hidden />
              </Button>
              {progress && (
                <Button variant="ghost" size="lg" onClick={() => setConfirmRestart(true)} className="w-full sm:w-auto">
                  <RotateCcw aria-hidden />
                  Start over
                </Button>
              )}
            </div>
          </div>
          <div id={pickerId} hidden={!picking}>
            {picking && (
              <ChoiceCards
                legend="Difficulty"
                value={difficulty}
                onChange={setDifficulty}
                options={DIFFICULTIES.map((value) => ({ value, label: DIFFICULTY_LABELS[value], description: DIFFICULTY_DESCRIPTIONS[value] }))}
              />
            )}
          </div>
        </section>
      )}

      {completed && progress?.completedAt && (
        <section aria-label="Completed" className="flex flex-col gap-3 rounded-xl border border-green/40 bg-green-soft p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <p className="flex items-start gap-2.5 text-base leading-relaxed text-fg">
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-green" />
            You finished this study on {formatDate(progress.completedAt)}.
          </p>
          {!blocked && (
            <Button variant="secondary" onClick={onReview} className="shrink-0">
              <BookMarked aria-hidden />
              Review your discovery
            </Button>
          )}
        </section>
      )}

      <p className="prose-scripture text-fg">{investigation.intro}</p>

      {commonQuestions.length > 0 && (
        <section aria-labelledby="common-questions" className="border-t border-line pt-6">
          <h2 id="common-questions" className="text-heading text-fg">
            Questions people ask
          </h2>
          <ul className="mt-4 flex flex-col gap-3">
            {commonQuestions.map((question) => (
              <li key={question} className="border-l-2 border-line-strong pl-4 font-serif text-[1.0625rem] leading-relaxed text-fg italic">
                {question}
              </li>
            ))}
          </ul>
        </section>
      )}

      <PrimaryQuestionCard investigation={investigation} />

      {blocked?.reason === "newer-content" ? (
        <section aria-labelledby="study-setup" className="flex flex-col gap-4 border-t border-line pt-6">
          <div>
            <h2 id="study-setup" className="text-heading text-fg">
              Your progress
            </h2>
            {/* Newer progress may stand on a step this version doesn't have. */}
            {progress && !completed && completion && findStep(investigation, progress.position) && (
              <p className="mt-1 text-sm leading-relaxed text-muted">
                You were on step {Math.min(completion.currentIndex + 1, completion.total)} of {completion.total}.
              </p>
            )}
          </div>
          <StorageNotice title="Your progress is kept as it was saved." message={blocked.message} detail="" onRetry={reload} retryLabel="Reload" />
        </section>
      ) : (completed || blocked) ? (
        <section aria-labelledby="study-setup" className="flex flex-col gap-6 border-t border-line pt-6">
          <div>
            <h2 id="study-setup" className="text-heading text-fg">
              How would you like to study?
            </h2>
            <p className="mt-1 text-base leading-relaxed text-muted">You can change it any time.</p>
          </div>
          {blocked && (
            <StorageNotice
              title="Your saved progress couldn’t be loaded."
              message={blocked.message}
              detail="You can still study without saving; what you do on this visit stays until you leave the page."
              onRetry={reload}
              retryLabel="Reload"
            />
          )}
          <ChoiceCards
            legend="Difficulty"
            columns={4}
            value={difficulty}
            onChange={setDifficulty}
            options={DIFFICULTIES.map((value) => ({ value, label: DIFFICULTY_LABELS[value], description: DIFFICULTY_DESCRIPTIONS[value] }))}
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button size="lg" onClick={begin} className="w-full sm:w-auto">
              {blocked ? "Study without saving" : "Look through the steps"}
              <ArrowRight aria-hidden />
            </Button>
            {progress && !blocked && (
              <Button variant="ghost" size="lg" onClick={() => setConfirmRestart(true)} className="w-full sm:w-auto">
                <RotateCcw aria-hidden />
                {completed ? "Study it again" : "Start over"}
              </Button>
            )}
          </div>
        </section>
      ) : null}

      <Dialog
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        title={completed ? "Study it again?" : "Start over?"}
        description={
          completed
            ? "Your steps start fresh. Your Discovery Card stays in your Notebook, and finishing again updates it."
            : "Your answers in this study start fresh. Anything already in your Notebook stays."
        }
        footer={
          <>
            <Button variant="secondary" data-autofocus onClick={() => setConfirmRestart(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setConfirmRestart(false);
                onRestart();
              }}
            >
              {completed ? "Study it again" : "Start over"}
            </Button>
          </>
        }
      />
    </div>
  );
}

/**
 * Saves the level a learner begins or resumes with as their preference, only if it differs: beginning with the
 * default doesn't store it as if it had been chosen (updatePreferences stores only changed fields, for the same
 * reason).
 */
function rememberDifficulty(difficulty: Difficulty) {
  if (readPreferences().difficulty !== difficulty) updatePreferences({ difficulty });
}

function PrimaryQuestionCard({ investigation }: { investigation: StudyInvestigation }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { id, note } = investigation.primaryQuestion;
  return (
    <section aria-labelledby="primary-question" className="border-t border-line pt-6">
      <h2 id="primary-question" className="text-heading text-fg">
        The question beneath this one
      </h2>
      <p className="mt-3 font-serif text-xl leading-snug text-fg">{PRIMARY_QUESTION_TEXT[id]}</p>
      <p className="measure mt-2 text-base leading-relaxed text-muted">{note}</p>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-md text-base font-semibold text-accent hover:text-accent-strong sm:min-h-0 sm:py-1"
      >
        Where this idea comes from
        <ChevronDown aria-hidden className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div id={panelId} className="motion-reveal mt-2 flex flex-col gap-2 text-sm leading-relaxed text-muted">
          <p>
            In his BYU devotional <cite className="not-italic text-fg">Stand Forever</cite> (January 2019), Elder Lawrence E. Corbridge
            distinguished a few primary questions from the many secondary ones. He taught that the primary questions are the most
            important to answer, and that their answers give perspective for the secondary questions.
          </p>
          <a
            href={STAND_FOR_EVER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 w-fit items-center text-accent hover:text-accent-strong hover:underline sm:min-h-0"
          >
            Read the devotional on BYU Speeches
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      )}
    </section>
  );
}
