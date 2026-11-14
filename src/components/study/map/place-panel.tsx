"use client";

import { ChevronDown, ChevronRight, X } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { BRANCH_LABELS, MAP_BRANCHES, type ChristMapLayout, type MapBranch } from "@/domain/study/christ-map";
import type { DiscoveryGraph } from "@/domain/study/graph";
import type { NodeRef } from "@/domain/study/vocabulary";
import { cn } from "@/lib/cn";
import { characterHref, connectHref, explorerHref, investigateHref } from "@/lib/routes";
import { KindSwatch } from "./node-style";
import { MAP_SHEET_CLASS, MapTrail } from "./node-panel";

export const PLACE_PANEL_TITLE_ID = "map-place-panel-title";

/** Where to find things for an empty branch. */
const WHERE_TO_FIND: Record<MapBranch, { href: string; label: string }[]> = {
  word: [
    { href: explorerHref(), label: "Explore scripture" },
    { href: connectHref(), label: "Connect with Christ" },
  ],
  character: [{ href: characterHref(), label: "Character of Christ" }],
  taught: [{ href: investigateHref(), label: "Start an investigation" }],
  questions: [{ href: investigateHref(), label: "Start an investigation" }],
};

/** 2 Nephi 25:26, as it reads in the Connect session "We Talk of Christ" (checked by a test). */
export const CENTER_VERSE = { text: "And we talk of Christ, we rejoice in Christ, we preach of Christ", reference: "2 Nephi 25:26" };

interface PlacePanelProps {
  graph: DiscoveryGraph;
  christ: ChristMapLayout;
  /** The branch to show, or null for the Savior at the center. */
  branch: MapBranch | null;
  newRefs: ReadonlySet<NodeRef>;
  /** Shown beside the Map on large screens when nothing is open: it can't be closed. */
  resting?: boolean;
  onClose?: () => void;
  onCenter: () => void;
  onBranch: (branch: MapBranch) => void;
  onNavigate: (ref: NodeRef) => void;
}

/** Details for the Savior at the center (the four branches) or for one branch (what hangs on it, in the order it was found). */
export function PlacePanel({ graph, christ, branch, newRefs, resting = false, onClose, onCenter, onBranch, onNavigate }: PlacePanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const title = branch ? BRANCH_LABELS[branch] : "Jesus Christ";
  const label = (ref: NodeRef) => graph.nodeByRef.get(ref)?.label ?? ref;

  return (
    <aside
      aria-labelledby={PLACE_PANEL_TITLE_ID}
      onKeyDown={(event) => {
        if (event.key === "Escape" && onClose && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
      className={resting ? "hidden flex-col rounded-2xl border border-line bg-surface lg:sticky lg:top-6 lg:flex" : MAP_SHEET_CLASS}
    >
      <header className="flex items-start gap-3 border-b border-line px-4 pt-3 pb-3 sm:px-5 lg:pt-4">
        <div className="min-w-0 flex-1">
          {branch && <MapTrail branch={null} onCenter={onCenter} />}
          <h2 id={PLACE_PANEL_TITLE_ID} tabIndex={-1} className={cn("text-lg leading-snug font-semibold tracking-tight text-fg outline-none", !branch && "font-serif text-xl")}>
            {title}
          </h2>
          {!branch && (
            <figure className="mt-2">
              <blockquote className="font-serif text-[0.95rem] leading-relaxed text-muted italic">“{CENTER_VERSE.text}…”</blockquote>
              <figcaption className="mt-1 scripture-caps text-subtle">{CENTER_VERSE.reference}</figcaption>
            </figure>
          )}
        </div>
        {!resting && (
          <div className="-mr-2 flex shrink-0 items-center">
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Show details" : "Minimize details"}
              onClick={() => setCollapsed((value) => !value)}
              className="flex size-11 items-center justify-center rounded-lg text-subtle hover:bg-surface-raised hover:text-fg lg:hidden"
            >
              <ChevronDown aria-hidden className={cn("size-5 motion-on:transition-transform", collapsed && "rotate-180")} />
            </button>
            {onClose && (
              <button
                type="button"
                aria-label="Close details"
                onClick={onClose}
                className="flex size-11 items-center justify-center rounded-lg text-subtle hover:bg-surface-raised hover:text-fg"
              >
                <X aria-hidden className="size-5" />
              </button>
            )}
          </div>
        )}
      </header>

      <div className={cn("flex flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5", collapsed && "hidden lg:flex")}>
        {branch === null ? (
          <ul aria-label="Branches" className="flex flex-col divide-y divide-line">
            {MAP_BRANCHES.map((each) => {
              const refs = christ.branches[each].refs;
              return (
                <li key={each}>
                  <button
                    type="button"
                    onClick={() => onBranch(each)}
                    className="group flex min-h-14 w-full items-center gap-3 py-2 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-fg group-hover:text-accent">{BRANCH_LABELS[each]}</span>
                      <span className="block truncate text-sm text-muted">
                        {refs.length === 0 ? "Nothing here yet" : refs.slice(0, 3).map(label).join(" · ")}
                      </span>
                    </span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-subtle" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : christ.branches[branch].refs.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted">Nothing here yet.</p>
            <div className="flex flex-wrap gap-2">
              {WHERE_TO_FIND[branch].map((link, index) => (
                <ButtonLink key={link.href} href={link.href} variant={index === 0 ? "secondary" : "link"} size="sm" className="h-11 sm:h-9">
                  {link.label}
                </ButtonLink>
              ))}
            </div>
          </div>
        ) : (
          <ul aria-label={`On ${BRANCH_LABELS[branch]}`} className="flex flex-col gap-1">
            {christ.branches[branch].refs.map((ref) => {
              const node = graph.nodeByRef.get(ref);
              if (!node) return null;
              return (
                <li key={ref}>
                  <button
                    type="button"
                    onClick={() => onNavigate(ref)}
                    className="group flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-surface-raised"
                  >
                    <KindSwatch kind={node.kind} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg group-hover:text-accent">{node.label}</span>
                    {newRefs.has(ref) && <Badge tone="accent">New</Badge>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
