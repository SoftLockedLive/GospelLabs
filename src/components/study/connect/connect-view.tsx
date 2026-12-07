"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { findConnectCard } from "@/domain/study/cards/connect";
import {
  adjacentInLane,
  laneForDay,
  lastOpenedBySession,
  sessionForLane,
  sessionForToday,
  sessionsInLane,
  type ConnectLane,
} from "@/domain/study/connect-helpers";
import { seriesInSeason } from "@/domain/study/connect-series";
import { CONNECT_FORMATS, type ConnectSession, type Source } from "@/domain/study/content-schema";
import { connectHref } from "@/lib/routes";
import { useDiscoveryCards, useExplorations } from "@/persistence/study-hooks";
import { ConnectFrame, ConnectHeader, ConnectLoading } from "./connect-layout";
import { ConnectSessionView } from "./connect-session";
import { recordSessionOpened } from "./connect-storage";
import { FormatPicker } from "./format-picker";

interface ConnectViewProps {
  sessions: ConnectSession[];
  /** Every source the sessions cite, by id. */
  sources: Record<string, Source>;
}

/**
 * Connect with Christ. Opens on today's format and the moment opened least
 * recently in it (or ?session=<id>); the learner can choose any format and
 * step to the previous or next moment in it. In a series' season (Christmas,
 * Dec 1–Jan 6) the series is offered first, as one more choice beside the
 * formats, and its moments are read in order. The only thing recorded is that
 * a moment was opened, so the rotation can offer something fresh.
 *
 * Opened from today's puzzle (?from=today, 4.8) it's the second half of the day's path: the moment ends with
 * one "Done" back Home, and there's no Previous or Next.
 */
export function ConnectView({ sessions, sources }: ConnectViewProps) {
  const params = useSearchParams();
  const requestedId = params.get("session");
  // Read once: choosing a moment tidies the address, but the path still ends Home.
  const [endsToday] = useState(() => params.get("from") === "today");
  const explorations = useExplorations("connect");
  const cards = useDiscoveryCards();
  // Fixed when the page opens, so the session never changes under someone reading past midnight.
  const [date] = useState(() => new Date());
  const [chosen, setChosen] = useState<{ id: string; lane: ConnectLane; focus: boolean } | null>(null);
  // The session the rotation first offered stays until the learner chooses another, even if what was opened
  // before only becomes known later (after a failed read is retried).
  const [shownId, setShownId] = useState<string | null>(null);

  // Until we know what was opened recently, show a placeholder rather than a session that might switch.
  const loaded = explorations.status !== "loading";
  const records = explorations.status === "ready" ? explorations.value : undefined;
  const lastOpened = useMemo(() => lastOpenedBySession(records ?? []), [records]);

  // The series in season, if any: offered first, beside the formats.
  const series = seriesInSeason(date, sessions);
  const today = laneForDay(date, sessions);

  let session: ConnectSession | undefined;
  let offered = false;
  if (loaded) {
    const requested = sessions.find((s) => s.id === requestedId);
    const shown = sessions.find((s) => s.id === shownId);
    offered = !chosen && !requested && !shown;
    session = chosen
      ? sessions.find((s) => s.id === chosen.id)
      : (requested ?? shown ?? sessionForToday(sessions, { date, lastOpened }) ?? sessions[0]);
  }
  if (session && offered) setShownId(session.id);
  // Which choice the moment is shown under: the one picked, else the series in season if the moment is in it.
  const inSeries = !!session && !!series && series.sessionIds.includes(session.id);
  const lane: ConnectLane | undefined = session && (chosen?.lane ?? (inSeries ? series!.id : session.format));

  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    recordSessionOpened(sessionId).catch(() => {
      // Without storage the rotation still works by day; it just can't remember what was opened.
    });
  }, [sessionId]);

  const available = CONNECT_FORMATS.filter((format) => sessions.some((s) => s.format === format));

  function choose(next: ConnectSession | undefined, nextLane: ConnectLane, focus: boolean) {
    if (!next) return;
    setChosen({ id: next.id, lane: nextLane, focus });
    // A ?session= link has done its job; don't reopen it on reload.
    if (requestedId) window.history.replaceState(null, "", connectHref());
  }

  function chooseLane(next: ConnectLane) {
    if (next === lane) return;
    choose(sessionForLane(sessions, next, { date, lastOpened }), next, false);
  }

  function step(direction: 1 | -1) {
    if (session && lane) choose(adjacentInLane(sessions, lane, session, direction), lane, true);
  }

  const note = (session && records?.find((record) => record.contentId === session.id)?.note) ?? "";
  const savedCard = session && cards.status === "ready" ? findConnectCard(cards.value.records, session.id) : undefined;
  const another = !!lane && !!session && sessionsInLane(sessions, lane).some((s) => s.id !== session.id);

  return (
    <ConnectFrame>
      <ConnectHeader />
      {!loaded ? (
        <ConnectLoading />
      ) : !session ? (
        <p className="mt-12 text-center font-serif text-lg text-sacred-muted">Sessions are being prepared. Please check back soon.</p>
      ) : (
        <>
          <FormatPicker value={lane ?? session.format} today={today} onChange={chooseLane} available={available} series={series} />
          <p aria-live="polite" className="sr-only">
            {chosen ? `Now showing ${session.title}${/[.!?…][”’"]?$/.test(session.title) ? "" : "."}` : ""}
          </p>
          <ConnectSessionView
            key={session.id}
            session={session}
            sources={sources}
            initialNote={note}
            noteUnavailable={explorations.status === "error" ? explorations.error.message : undefined}
            onRetryNote={explorations.retry}
            savedCard={savedCard}
            cardsReady={cards.status === "ready"}
            cardsUnavailable={cards.status === "error" ? cards.error.message : undefined}
            focusOnShow={chosen?.focus ?? false}
            endsToday={endsToday}
          />
          {/* The other moments, after this one rather than above it, so the moment comes first on a phone. */}
          {another && !endsToday && (
            <nav aria-label="Moments" className="mt-10 flex flex-wrap justify-center gap-2 border-t border-sacred-line pt-6">
              <Button variant="ghost" onClick={() => step(-1)}>
                <ChevronLeft aria-hidden />
                Previous<span className="sr-only"> moment</span>
              </Button>
              <Button variant="ghost" onClick={() => step(1)}>
                Next<span className="sr-only"> moment</span>
                <ChevronRight aria-hidden />
              </Button>
            </nav>
          )}
        </>
      )}
    </ConnectFrame>
  );
}
