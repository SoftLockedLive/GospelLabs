"use client";

import { ArrowDown, ChevronRight } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { ProvenanceLabel, SourceKindBadge } from "@/components/study/shared/provenance";
import { SourceCard, SourceLink, VerseText } from "@/components/study/shared/source-card";
import { ArtImage } from "@/components/ui/art-image";
import { Button, ButtonLink } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { connectMoment, hasDeeper } from "@/domain/study/connect-moment";
import type { ConnectNoticeAt, ConnectSession, Source } from "@/domain/study/content-schema";
import type { DiscoveryCard } from "@/domain/study/user-data";
import { artCredit, artFor, connectArtUse } from "@/lib/art";
import { cn } from "@/lib/cn";
import { Rest } from "./connect-layout";
import { PrivateNote } from "./private-note";
import { SaveToNotebook } from "./save-to-notebook";
import { TakeAMoment } from "./take-a-moment";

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
  /** Opens the next moment in this format. */
  onNext?: () => void;
  /** Today's path (after today's puzzle): the moment ends with one "Done" back Home instead of Close. */
  endsToday?: boolean;
  /** Move focus to the title when the moment appears (after Previous or Next). */
  focusOnShow?: boolean;
}

/**
 * One Connect with Christ session, shown as a moment of about five minutes
 * (connect-moment.ts): its painting where one fits, title, setting, and
 * passage (in See, details worth noticing open from their phrases in the
 * verses); then the phrases to stay with, another witness, and the questions
 * to ponder that the session's moment shows. The rest of the session (what the
 * sources show, more details, phrases and questions) waits under "Go deeper". Then an optional pause, an
 * optional invitation to pray, an optional private note, and an optional save
 * to the Notebook. Nothing is required, scored, or timed.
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
  onNext,
  endsToday = false,
  focusOnShow = false,
}: ConnectSessionViewProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const reflectionId = `${id}-reflection`;
  const ponderId = `${id}-ponder`;
  const source = sources[session.sourceId];
  const moment = connectMoment(session);
  const witnessEntry = moment.witness ?? moment.deeper.witness;
  const witness = witnessEntry ? sources[witnessEntry.sourceId] : undefined;
  const artUse = connectArtUse(session.id);
  const artwork = artFor(artUse);
  /** The moment opens on its passage; Continue shows the rest. */
  const [reflecting, setReflecting] = useState(false);
  const [note, setNote] = useState(initialNote);
  // Start from the saved note once it can be read; from then on the field holds the learner's text.
  const [noteRead, setNoteRead] = useState(noteUnavailable === undefined);
  if (!noteRead && noteUnavailable === undefined) {
    setNoteRead(true);
    setNote(initialNote);
  }
  const pendingFocus = useRef<string | null>(focusOnShow ? titleId : null);

  // When the rest of the moment appears, move focus to its heading so keyboard and screen-reader users land there.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    document.getElementById(target)?.focus();
  }, [reflecting]);

  function reflect() {
    // The phrase comes first; a session without one starts at its question.
    pendingFocus.current = moment.reflection && source ? reflectionId : ponderId;
    setReflecting(true);
  }

  const supporting = [...new Set(moment.deeper.insights.flatMap((insight) => insight.sourceIds))]
    .filter((sourceId) => sourceId !== session.sourceId)
    .map((sourceId) => sources[sourceId])
    .filter((s): s is Source => !!s);

  return (
    <article aria-labelledby={titleId} className="mt-12 sm:mt-14">
      {/* A print taped onto the page, a little turned, with its museum label written under it. */}
      {artwork && (
        <figure className="mb-8">
          <div className="tape -rotate-[0.8deg] border-[6px] border-white bg-white outline outline-1 outline-line-strong/40 [--tape-turn:-3deg] dark:border-surface-raised dark:bg-surface-raised">
            <ArtImage use={artUse} ratio="standard" priority sizes="(min-width: 40rem) 38rem, 100vw" className="w-full" />
          </div>
          <figcaption className="mt-3 text-center font-hand text-sm leading-snug text-sacred-muted">{artCredit(artwork)}</figcaption>
        </figure>
      )}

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
        <div className="mt-8 border-t-[1.5px] border-margin pt-3">
          <p className="kicker text-sacred-accent">The question</p>
          <p className="mt-1.5 font-serif text-xl leading-snug text-pretty text-sacred-fg">{session.question}</p>
        </div>
      )}

      {source && <Scripture source={source} notices={moment.noticesAt} />}

      {!reflecting && <ContinueButton onClick={reflect} />}

      {reflecting && (
        <div className="motion-reveal">
          {source && moment.reflections.length > 0 && (
            <section aria-labelledby={`${reflectionId}-heading`}>
              {/* One region for every phrase (persona pass 2026-11-30: VoiceOver heard four regions with one name). */}
              <h3 id={`${reflectionId}-heading`} className="sr-only">
                {moment.reflections.length === 1 ? "A phrase to stay with" : "Phrases to stay with"}
              </h3>
              {moment.reflections.map((reflection, index) => (
              <div key={`${reflection.verse}-${reflection.phrase}`}>
                <Rest />
                <div className="text-center">
                  {/* A one-verse passage needs no reference on the phrase. */}
                  {(source.verses?.length ?? 0) > 1 && (
                    <p className="mb-3 scripture-caps text-sacred-accent">{verseReference(source.label, reflection.verse)}</p>
                  )}
                  <p
                    id={index === 0 ? reflectionId : undefined}
                    tabIndex={index === 0 ? -1 : undefined}
                    className="mx-auto max-w-md rounded-lg font-serif text-[1.375rem] leading-snug text-balance text-sacred-fg outline-none sm:text-2xl"
                  >
                    {reflection.phrase}
                  </p>
                  <p className="mx-auto mt-4 max-w-sm font-serif text-lg leading-relaxed text-pretty text-sacred-muted">{reflection.prompt}</p>
                </div>
              </div>
              ))}
            </section>
          )}

          {moment.witness && witness && (
            <>
              <Rest />
              <AnotherWitness id={`${session.id}-witness`} note={moment.witness.note} source={witness} />
            </>
          )}

          {moment.questions.length > 0 && (
            <section aria-labelledby={ponderId}>
              <Rest />
              <div className="text-center">
                <h3
                  id={ponderId}
                  tabIndex={-1}
                  className="rounded-lg font-serif text-xl font-medium outline-none"
                >
                  Ponder
                </h3>
                {moment.questions.map((question) => (
                  <p key={question} className="mx-auto mt-5 max-w-md font-serif text-lg leading-relaxed text-pretty">
                    {question}
                  </p>
                ))}
              </div>
            </section>
          )}

          {hasDeeper(moment) && (
            <Disclosure variant="plain" summary="Go deeper" className="mx-auto mt-10 max-w-md [&>summary]:justify-center [&>summary]:text-sacred-accent">
              <GoDeeper moment={moment} session={session} source={source} witness={witness} sources={sources} supporting={supporting} />
            </Disclosure>
          )}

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
            <div className="flex flex-wrap justify-center gap-3">
              {endsToday ? (
                <ButtonLink href="/" size="lg" className="min-w-32">
                  Done<span className="sr-only"> for today, back Home</span>
                </ButtonLink>
              ) : (
                <ButtonLink href="/" variant="secondary" size="lg">
                  Close<span className="sr-only"> and return Home</span>
                </ButtonLink>
              )}
              {onNext && (
                <Button variant="ghost" size="lg" onClick={onNext}>
                  Next<span className="sr-only"> moment</span>
                  <ChevronRight aria-hidden />
                </Button>
              )}
            </div>
          </footer>
        </div>
      )}
    </article>
  );
}

/**
 * Everything the session has beyond the moment, folded until the learner wants it: what the sources show
 * (Understand), details not tied to a phrase, more phrases, another witness, and more questions.
 */
function GoDeeper({
  moment,
  session,
  source,
  witness,
  sources,
  supporting,
}: {
  moment: ReturnType<typeof connectMoment>;
  session: ConnectSession;
  source?: Source;
  witness?: Source;
  sources: Readonly<Record<string, Source>>;
  supporting: Source[];
}) {
  const { notices, insights, phrases, questions } = moment.deeper;
  const multiVerse = (source?.verses?.length ?? 0) > 1;
  const othersShown = insights.length > 0 || notices.length > 0 || (phrases.length > 0 && !!source) || (!!moment.deeper.witness && !!witness);
  return (
    <div className="flex flex-col gap-10 pt-6 text-left">
      {(insights.length > 0 || notices.length > 0) && (
        <section aria-labelledby={`${session.id}-consider`}>
          <div className="flex flex-col items-center gap-2 text-center">
            <h3 id={`${session.id}-consider`} className="font-serif text-xl font-medium">
              {session.format === "understand" ? "What the sources show" : "Details worth noticing"}
            </h3>
            <ProvenanceLabel provenance="suggested" />
          </div>
          {notices.length > 0 && (
            <ul className="mt-6 flex flex-col gap-4">
              {notices.map((detail) => (
                <li key={detail} className="flex gap-3 font-serif text-[1.0625rem] leading-relaxed text-pretty">
                  <span aria-hidden className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-sacred-accent" />
                  {detail}
                </li>
              ))}
            </ul>
          )}
          {insights.length > 0 && (
            <ul className="mt-6 flex flex-col gap-6">
              {insights.map((insight) => (
                <li key={insight.text} className="border-t border-sacred-line pt-3">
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
        </section>
      )}

      {phrases.length > 0 && source && (
        <section aria-labelledby={`${session.id}-phrases`}>
          <h3 id={`${session.id}-phrases`} className="text-center font-serif text-xl font-medium">
            More phrases
          </h3>
          <ul className="mt-6 flex flex-col gap-8">
            {phrases.map((phrase) => (
              <li key={`${phrase.verse}-${phrase.phrase}`} className="text-center">
                {multiVerse && <p className="mb-2 scripture-caps text-sacred-accent">{verseReference(source.label, phrase.verse)}</p>}
                <p className="mx-auto max-w-md font-serif text-xl leading-snug text-balance text-sacred-fg">{phrase.phrase}</p>
                <p className="mx-auto mt-3 max-w-sm font-serif text-[1.0625rem] leading-relaxed text-pretty text-sacred-muted">{phrase.prompt}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {moment.deeper.witness && witness && <AnotherWitness id={`${session.id}-witness`} note={moment.deeper.witness.note} source={witness} />}

      {questions.length > 0 && (
        <section aria-labelledby={othersShown ? `${session.id}-more-ponder` : undefined}>
          {/* Only a heading when Go deeper holds more than these questions; alone, "Go deeper" already says it. */}
          {othersShown && (
            <h3 id={`${session.id}-more-ponder`} className="mb-6 text-center font-serif text-xl font-medium">
              More to ponder
            </h3>
          )}
          <ul className="flex flex-col gap-5">
            {questions.map((question) => (
              <li key={question} className="text-center font-serif text-lg leading-relaxed text-pretty">
                {question}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A second scripture that echoes the passage, with Gospel Labs' note on how. Shown in the moment or under Go deeper. */
function AnotherWitness({ id, note, source }: { id: string; note: string; source: Source }) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="text-center font-serif text-xl font-medium">
        Another witness
      </h3>
      <p className="mt-6 font-serif text-[1.0625rem] leading-relaxed text-pretty">{note}</p>
      <ProvenanceLabel provenance="suggested" className="mt-2" />
      <Scripture source={source} className="mt-6" />
    </section>
  );
}

/** "John 11:32–36" and verse 35 → "John 11:35". */
export function verseReference(label: string, verse: number): string {
  return /:\d+(?:–\d+)?$/.test(label) ? label.replace(/:\d+(?:–\d+)?$/, `:${verse}`) : `${label}, verse ${verse}`;
}

function Scripture({ source, notices = [], className = "mt-8" }: { source: Source; notices?: readonly ConnectNoticeAt[]; className?: string }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={`${className} border-y-[1.5px] border-sacred-line py-6 sm:py-8`}>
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
