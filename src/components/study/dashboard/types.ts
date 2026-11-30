/**
 * Lightweight content summaries the dashboard page (a server component)
 * passes to the dashboard's client components, so the full study content
 * never ships to the browser just to render the home page.
 */
import type { DailyHomeContent } from "@/components/daily/daily-home-card";
import type { ConnectFormat } from "@/domain/study/content-schema";
import type { InvestigationSummary } from "@/domain/study/suggestions";
import type { PackSummary } from "./keep-playing";

export type { InvestigationSummary };

export interface ConnectSessionSummary {
  id: string;
  format: ConnectFormat;
  title: string;
}

export interface DashboardContent {
  investigations: InvestigationSummary[];
  connectSessions: ConnectSessionSummary[];
  /** The daily puzzle's dates and titles (4.0), for the card at the top. Optional so older callers still render. */
  daily?: DailyHomeContent;
  /** Puzzle packs without answers (4.5), for "More puzzles" once today's puzzle is done. */
  packs?: PackSummary[];
}
