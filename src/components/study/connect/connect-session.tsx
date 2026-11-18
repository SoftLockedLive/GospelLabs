"use client";

import { ArrowDown, Shuffle } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { ProvenanceLabel, SourceKindBadge } from "@/components/study/shared/provenance";
import { SourceCard, SourceLink, VerseText } from "@/components/study/shared/source-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { noticesAt, noticesListed, type ConnectNoticeAt, type ConnectSession, type Source } from "@/domain/study/content-schema";
import type { DiscoveryCard } from "@/domain/study/user-data";
import { cn } from "@/lib/cn";
import { Rest } from "./connect-layout";
import { PrivateNote } from "./private-note";
import { SaveToNotebook } from "./save-to-notebook";
import { TakeAMoment } from "./take-a-moment";

/** The session unfolds in parts; earlier parts stay on the page so the verses can be read again. */
const STAGES = ["read", "consider", "phrases", "witness", "ponder"] as const;
type Stage = (typeof STAGES)[number];

interface ConnectSessionViewProps {
  session: ConnectSession;
  sources: Readonly<Record<string, Source>>;
  /** The private note saved with this session earlier, if any. */
  initialNote: string;
  /**
   * Why the saved note can't be read, if it can't. Until it can, the note field isn't offered: a note typed
   * then would replace the saved one unseen.
   */
  noteUnavailable?: string;
  /** Reads the saved note again after noteUnavailable. */
  onRetryNote?: () => void;
  /** The Notebook card already saved from this session, if any. */
  savedCard?: DiscoveryCard;
  /** False while saved cards load or if they can't be read. */
  cardsReady: boolean;
  /** Why saved cards can't be read, if they can't. */
  cardsUnavailable?: string;
  onShowAnother?: () => void;
  /** Move focus to the title when the session appears (after choosing another from the end). */
  focusOnShow?: boolean;
}

/**
 * One Connect with Christ session: setting, scripture (in See, its details
 * worth noticing open from their phrases in the verses), any other details
 * (See) or what the sources show (Understand), its phrases read slowly one at a
 * time, another witness, things to ponder, an optional pause,
 * an optional invitation to pray, an optional private note, and an optional
 * save to the Notebook. Nothing is required, scored, or timed.
 */
export function ConnectSessionView({
  session,
  sources,
  initialNote,
  noteUnavailable,
  onRetryNote,
  savedCard,
  cardsReady,
  cardsUnavailable,
  onShowAnother,
  focusOnShow = false,
}: ConnectSessionViewProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const considerId = `${id}-consider`;
  const phrasesId = `${id}-phrases`;
  const witnessId = `${id}-witness`;
  const ponderId = `${id}-ponder`;
  const source = sources[session.sourceId];
  const witness = session.witness ? sources[session.witness.sourceId] : undefined;
  const listed = noticesListed(session.notice);
  const present: Record<Stage, boolean> = {
    read: true,
    consider: listed.length > 0 || session.insights.length > 0,
    phrases: session.phrases.length > 0 && !!source,
    witness: !!witness,
    ponder: true,
  };
  const headingFor: Record<Stage, string> = { read: titleId, consider: considerId, phrases: phrasesId, witness: witnessId, ponder: ponderId };
  const [stage, setStage] = useState<Stage>("read");
  /** How many phrases are showing (they appear one at a time). */
  const [phrasesShown, setPhrasesShown] = useState(1);
  const [note, setNote] = useState(initialNote);
  // Start from the saved note once it can be read; from then on the field holds the learner's text.
  const [noteRead, setNoteRead] = useState(noteUnavailable === undefined);
  if (!noteRead && noteUnavailable === undefined) {
    setNoteRead(true);
    setNote(initialNote);
  }
  const pendingFocus = useRef<string | null>(focusOnShow ? titleId : null);

  // When a new part appears, move focus to its heading so keyboard and screen-reader users land there.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    document.getElementById(target)?.focus();
  }, [stage, phrasesShown]);

  const reached = (part: Stage) => STAGES.indexOf(stage) >= STAGES.indexOf(part);

  function advance() {
    const next = STAGES.slice(STAGES.indexOf(stage) + 1).find((part) => present[part]) ?? "ponder";
    pendingFocus.current = headingFor[next];
    setStage(next);
  }

  function showNextPhrase() {
    pendingFocus.current = `${phrasesId}-${phrasesShown}`;
    setPhrasesShown((count) => count + 1);
  }

  const supporting = [...new Set(session.insights.flatMap((insight) => insight.sourceIds))]
    .filter((sourceId) => sourceId !== session.sourceId)
    .map((sourceId) => sources[sourceId])
    .filter((s): s is Source => !!s);

  return (
    <article aria-labelledby={titleId} className="mt-12 sm:mt-14">
      {/* The format picker above already shows which kind of session this is. */}
      <header className="text-center">
        <h2
          id={titleId}
          tabIndex={-1}
          className="rounded-lg font-serif text-[1.75rem] leading-tight font-medium text-balance outline-none sm:text-[2rem]"
        >
          {session.title}
        </h2>
      </header>

      <p className="mt-6 font-serif text-[1.0625rem] leading-relaxed text-pretty text-sacred-muted">{session.intro}</p>

      {session.question && (
        <div className="mt-8 border-l-2 border-sacred-accent/60 pl-4">
          <p className="scripture-caps text-sacred-accent">The question</p>
          <p className="mt-1.5 font-serif text-xl leading-snug text-pretty text-sacred-fg">{session.question}</p>
        </div>
      )}

      {source && <Scripture source={source} notices={noticesAt(session.notice)} />}

      {stage === "read" && <ContinueButton onClick={advance} />}

      {reached("consider") && present.consider && (
        <section aria-labelledby={considerId} className="motion-reveal">
          <Rest />
          <div className="flex flex-col items-center gap-2 text-center">
            <h3 id={considerId} tabIndex={-1} className="rounded-lg font-serif text-xl font-medium outline-none">
              {session.format === "understand" ? "What the sources show" : "Details worth noticing"}
            </h3>
            <ProvenanceLabel provenance="suggested" />
          </div>

          {listed.length > 0 && (
            <ul className="mt-6 flex flex-col gap-4">
              {listed.map((detail) => (
                <li key={detail} className="flex gap-3 font-serif text-[1.0625rem] leading-relaxed text-pretty">
                  <span aria-hidden className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-sacred-accent" />
                  {detail}
                </li>
              ))}
            </ul>
          )}

          {session.insights.length > 0 && (
            <ul className="mt-6 flex flex-col gap-6">
              {session.insights.map((insight) => (
                <li key={insight.text} className="border-l-2 border-sacred-line pl-4">
                  <p className="font-serif text-[1.0625rem] leading-relaxed text-pretty">{insight.text}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-sacred-muted">
                    <span>From</span>
                    {insight.sourceIds.map((sourceId) => {
                      const cited = sources[sourceId];
                      return cited ? (
                        <SourceLink key={sourceId} source={cited} className="text-xs">
                          {cited.label}
                        </SourceLink>
                      ) : null;
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {supporting.length > 0 && (
            <Disclosure
              variant="plain"
              summary={supporting.length === 1 ? `Read ${supporting[0].label}` : "Read the other sources"}
              className="mt-6"
            >
              <div className="flex flex-col gap-3">
                {supporting.map((s) => (
                  <SourceCard key={s.id} source={s} headingLevel="h4" />
                ))}
              </div>
            </Disclosure>
          )}

          {stage === "consider" && <ContinueButton onClick={advance} />}
        </section>
      )}

      {reached("phrases") && present.phrases && source && (
        <section aria-labelledby={phrasesId} className="motion-reveal">
          <Rest />
          <div className="text-center">
            <h3 id={phrasesId} tabIndex={-1} className="rounded-lg font-serif text-xl font-medium outline-none">
              Phrase by phrase
            </h3>
          </div>
          <ol className="mt-8 flex flex-col gap-10">
            {session.phrases.slice(0, phrasesShown).map((phrase, index) => (
              <li key={`${phrase.verse}-${phrase.phrase}`} className="motion-reveal text-center">
                {/* A one-verse passage needs no reference on every phrase. */}
                {(source.verses?.length ?? 0) > 1 && <p className="mb-3 scripture-caps text-sacred-accent">{verseReference(source.label, phrase.verse)}</p>}
                <p
                  id={`${phrasesId}-${index}`}
                  tabIndex={-1}
                  className="mx-auto max-w-md rounded-lg font-serif text-[1.375rem] leading-snug text-balance text-sacred-fg outline-none sm:text-2xl"
                >
                  {phrase.phrase}
                </p>
                <p className="mx-auto mt-4 max-w-sm font-serif text-lg leading-relaxed text-pretty text-sacred-muted italic">{phrase.prompt}</p>
              </li>
            ))}
          </ol>
          {stage === "phrases" &&
            (phrasesShown < session.phrases.length ? (
              <div className="mt-10 flex justify-center">
                <Button variant="secondary" size="lg" onClick={showNextPhrase}>
                  Next phrase
                </Button>
              </div>
            ) : (
              <ContinueButton onClick={advance} />
            ))}
        </section>
      )}

      {reached("witness") && session.witness && witness && (
        <section aria-labelledby={witnessId} className="motion-reveal">
          <Rest />
          <div className="flex flex-col items-center gap-2 text-center">
            <h3 id={witnessId} tabIndex={-1} className="rounded-lg font-serif text-xl font-medium outline-none">
              Another witness
            </h3>
          </div>
          <p className="mt-6 font-serif text-[1.0625rem] leading-relaxed text-pretty">{session.witness.note}</p>
          <ProvenanceLabel provenance="suggested" className="mt-2" />
          <Scripture source={witness} className="mt-6" />
          {stage === "witness" && <ContinueButton onClick={advance} />}
        </section>
      )}

      {reached("ponder") && (
        <div className="motion-reveal">
          <Rest />
          <section aria-labelledby={ponderId}>
            <div className="text-center">
              <h3 id={ponderId} tabIndex={-1} className="rounded-lg font-serif text-xl font-medium outline-none">
                Ponder
              </h3>
            </div>
            <ul className="mt-6 flex flex-col gap-5">
              {session.ponder.map((question) => (
                <li key={question} className="text-center font-serif text-lg leading-relaxed text-pretty italic">
                  {question}
                </li>
              ))}
            </ul>
          </section>

          <div className="mt-12">
            <TakeAMoment />
          </div>

          {session.prayer && (
            <>
              <Rest />
              <section aria-labelledby={`${id}-prayer`} className="text-center">
                <h3 id={`${id}-prayer`} className="font-serif text-xl font-medium">
                  Prayer
                </h3>
                <p className="mt-4 font-serif text-lg leading-relaxed text-pretty">{session.prayer}</p>
              </section>
            </>
          )}

          <Rest />
          <section aria-label="Your note and Notebook" className="flex flex-col gap-8">
            {noteRead ? (
              <PrivateNote sessionId={session.id} value={note} onChange={setNote} />
            ) : (
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm text-sacred-muted">Your note can’t be opened right now. {noteUnavailable}</p>
                {onRetryNote && (
                  <Button variant="secondary" size="sm" onClick={onRetryNote}>
                    Try again
                  </Button>
                )}
              </div>
            )}
            {source && (
              <SaveToNotebook
                session={session}
                source={source}
                note={note}
                savedCard={savedCard}
                ready={cardsReady}
                unavailable={cardsUnavailable}
              />
            )}
          </section>

          <Rest />
          <footer className="text-center">
            <p className="font-serif text-lg text-pretty text-sacred-muted">Carry these verses with you today.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/" variant="secondary" size="lg">
                Close<span className="sr-only"> and return Home</span>
              </ButtonLink>
              {onShowAnother && (
                <Button variant="ghost" size="lg" onClick={onShowAnother}>
                  <Shuffle aria-hidden />
                  Show me a different one
                </Button>
              )}
            </div>
          </footer>
        </div>
      )}
    </article>
  );
}

/** "John 11:32–36" and verse 35 → "John 11:35". */
export function verseReference(label: string, verse: number): string {
  return /:\d+(?:–\d+)?$/.test(label) ? label.replace(/:\d+(?:–\d+)?$/, `:${verse}`) : `${label}, verse ${verse}`;
}

function Scripture({ source, notices = [], className = "mt-8" }: { source: Source; notices?: readonly ConnectNoticeAt[]; className?: string }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={`${className} rounded-2xl border border-sacred-line px-5 py-6 sm:px-8 sm:py-8`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="font-serif text-lg font-semibold">
          {source.label}
        </h3>
        <SourceKindBadge kind={source.kind} />
      </div>
      {notices.length > 0 ? (
        <>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-sacred-muted">
            Tap a marked phrase for a detail worth noticing.
            <ProvenanceLabel provenance="suggested" />
          </p>
          <NoticingVerses source={source} notices={notices} />
        </>
      ) : (
        <VerseText source={source} className="mt-4 gap-3! text-[1.0625rem]! leading-[1.85]! text-sacred-fg! sm:text-lg!" />
      )}
      <SourceLink source={source} className="mt-4" />
    </section>
  );
}

/**
 * The verses with each detail's phrase marked. Tapping a phrase opens its detail under the verse (and tapping
 * it again closes it), so the learner looks in the scripture first. The verse text is shown exactly as written.
 */
function NoticingVerses({ source, notices }: { source: Source; notices: readonly ConnectNoticeAt[] }) {
  const id = useId();
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  return (
    <div className="mt-4 flex flex-col gap-3 font-serif text-[1.0625rem] leading-[1.85] text-sacred-fg sm:text-lg">
      {source.verses?.map((verse) => {
        // The registry checks each phrase is in its verse exactly and that none overlap.
        const marked = notices
          .map((notice, index) => ({ notice, index, at: notice.verse === verse.number ? verse.text.indexOf(notice.phrase) : -1 }))
          .filter((item) => item.at >= 0)
          .sort((a, b) => a.at - b.at);
        let from = 0;
        return (
          <div key={verse.number}>
            <p>
              <b className="mr-1.5 text-[0.85em] font-bold">{verse.number}</b>
              {marked.map(({ notice, index, at }) => {
                const before = verse.text.slice(from, at);
                from = at + notice.phrase.length;
                const isOpen = open.has(index);
                return (
                  <Fragment key={index}>
                    {before}
                    {/* A span, not a <button>, so a long phrase wraps with the verse like the rest of the text. */}
                    <span
                      role="button"
                      tabIndex={0}
                      aria-expanded={isOpen}
                      aria-controls={`${id}-${index}`}
                      onClick={() => toggle(index)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        toggle(index);
                      }}
                      className={cn(
                        "cursor-pointer rounded-[3px] px-0.5 py-0.5 [box-decoration-break:clone] underline decoration-[1.5px] underline-offset-[6px] [-webkit-box-decoration-break:clone]",
                        isOpen
                          ? "bg-highlight text-highlight-fg decoration-highlight-line decoration-2"
                          : "decoration-sacred-accent decoration-dotted hover:bg-sacred-line",
                      )}
                    >
                      {notice.phrase}
                    </span>
                  </Fragment>
                );
              })}
              {verse.text.slice(from)}
            </p>
            {marked.map(({ notice, index }) => (
              <p
                key={index}
                id={`${id}-${index}`}
                hidden={!open.has(index)}
                className="motion-reveal mt-2 border-l-2 border-sacred-accent/60 pl-4 text-[1.0625rem] leading-relaxed text-pretty"
              >
                {notice.text}
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function ContinueButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="mt-10 flex justify-center">
      <Button variant="secondary" size="lg" onClick={onClick}>
        Continue
        <ArrowDown aria-hidden />
      </Button>
    </div>
  );
}
