import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/app-shell";
import { AdventCalendar, type AdventExtra } from "@/components/study/advent/advent-calendar";
import { CHRISTMAS_SERIES, seriesSessions } from "@/domain/study/connect-series";
import { adventDoorArt } from "@/lib/advent-art";
import { DAILY_CONTENT } from "@/lib/daily-content";
import { listPuzzlePacks } from "@/lib/puzzle-packs";
import { caseFileHref, connectHref, puzzlesHref } from "@/lib/routes";
import { getCaseFile, listConnectSessions } from "@/lib/study-content";

const TITLE = "Advent with Gospel Labs";
const DESCRIPTION = "A door a day from December 1 to Christmas, each one a short scripture puzzle.";

/** Its own link preview (4.5): the image is opengraph-image.jpg beside this file (made by scripts/advent-preview.mjs). */
export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "Gospel Labs", title: TITLE, description: DESCRIPTION, url: "/christmas" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

/** The Christmas case file and pack (4.5), by id: either is left out if it isn't published. */
const CHRISTMAS_CASE = "how-did-they-know";
const CHRISTMAS_PACK = "christmas";

/** Christmas (4.5): the Advent calendar, then the season's Connect series, case file and puzzle pack. */
export default function ChristmasPage() {
  // Only December's puzzles, without answers: which one a door holds is decided in the browser, by date.
  const puzzles = DAILY_CONTENT.puzzles.filter(({ date }) => date.slice(5, 7) === "12").map(({ id, date, type, title }) => ({ id, date, type, title }));

  const extras: AdventExtra[] = [];
  const moments = seriesSessions(listConnectSessions(), CHRISTMAS_SERIES);
  if (moments.length > 0) {
    extras.push({
      id: "connect",
      kicker: "Connect with Christ",
      title: CHRISTMAS_SERIES.description,
      meta: `${moments.length} moments`,
      // /connect offers the series first in its season; outside it, this opens the series' first moment.
      href: connectHref(),
      outOfSeasonHref: connectHref(moments[0].id),
    });
  }
  const caseFile = getCaseFile(CHRISTMAS_CASE);
  if (caseFile) extras.push({ id: "case", kicker: "Case file", title: caseFile.title, meta: caseFile.question, href: caseFileHref(caseFile.id) });
  const pack = listPuzzlePacks().find((item) => item.id === CHRISTMAS_PACK);
  if (pack) extras.push({ id: "pack", kicker: "Puzzle pack", title: pack.description, meta: `${pack.puzzles.length} puzzles`, href: puzzlesHref({ pack: pack.id }) });

  return (
    <PageContainer>
      <AdventCalendar puzzles={puzzles} art={adventDoorArt()} extras={extras} />
    </PageContainer>
  );
}
