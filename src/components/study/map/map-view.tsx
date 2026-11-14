"use client";

import { BookOpenText, Compass, FileWarning, List, NotebookText, Plus, Waypoints } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { StorageErrorState } from "@/components/investigations/storage-error-state";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { BRANCH_LABELS, BRANCH_OF_KIND, MAP_BRANCHES, type MapBranch } from "@/domain/study/christ-map";
import { buildDiscoveryGraph, nodesNewSince } from "@/domain/study/graph";
import type { DiscoveryCard, PersonalConnection } from "@/domain/study/user-data";
import { isNodeRef, NODE_KIND_LABELS, NODE_KINDS, type NodeRef } from "@/domain/study/vocabulary";
import { currentMotionLevel, readPreferences, updatePreferences } from "@/lib/preferences";
import { explorerHref, investigateHref, mapHref, notebookHref } from "@/lib/routes";
import { useDiscoveryCards, usePersonalConnections } from "@/persistence/study-hooks";
import { ConnectionDialog, type ConnectionEditor } from "./connection-dialog";
import { DeleteConnectionDialog } from "./delete-connection-dialog";
import { MAP_CANVAS_ID, MapCanvas, type MapCanvasHandle } from "./map-canvas";
import { branchPlace, computeMapLayout, placeBranch, type MapPlace } from "./map-layout";
import { listItemId, MapListView } from "./map-list-view";
import { NODE_PANEL_TITLE_ID, NodePanel } from "./node-panel";
import { PLACE_PANEL_TITLE_ID, PlacePanel } from "./place-panel";
import { EDGE_LEGEND, EdgeSwatch, KindSwatch } from "./node-style";

const NO_CARDS: DiscoveryCard[] = [];
const NO_CONNECTIONS: PersonalConnection[] = [];

/** The kinds of things on each branch, for the key under the Map. */
const KINDS_ON: Record<MapBranch, (typeof NODE_KINDS)[number][]> = Object.fromEntries(
  MAP_BRANCHES.map((branch) => [branch, NODE_KINDS.filter((kind) => BRANCH_OF_KIND[kind] === branch)]),
) as Record<MapBranch, (typeof NODE_KINDS)[number][]>;

type ViewMode = "graph" | "list";

const VIEW_OPTIONS: readonly SegmentedOption<ViewMode>[] = [
  { value: "graph", label: "Map", icon: Waypoints },
  { value: "list", label: "List", icon: List },
];

/**
 * The Discovery Map (/map, optionally ?node=kind:id). Jesus Christ is at the
 * center, and everything a learner discovers hangs on one of four branches
 * reaching out from Him (see christ-map.ts). Computed from the learner's
 * Discovery Cards and their own connections, never prepopulated: it grows
 * only from what they actually discover.
 */
export function MapView() {
  const router = useRouter();
  const nodeParam = useSearchParams().get("node");
  const cardsState = useDiscoveryCards();
  const connectionsState = usePersonalConnections();
  const hintId = useId();
  const canvas = useRef<MapCanvasHandle>(null);

  // Captured once: the node to open on, and the previous visit (so new nodes stay marked during this one).
  const [initialFocus] = useState<NodeRef | null>(() => (isNodeRef(nodeParam) ? nodeParam : null));
  const [since] = useState<string | undefined>(() => (typeof window === "undefined" ? undefined : readPreferences().lastMapVisit));
  const [mode, setMode] = useState<ViewMode>("graph");
  /** The Savior at the center or a branch, when one of those is open (a node is open through ?node=). */
  const [place, setPlace] = useState<MapPlace | null>(null);
  const [editor, setEditor] = useState<ConnectionEditor | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<PersonalConnection | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const cards = useMemo(() => (cardsState.status === "ready" ? cardsState.value.records : NO_CARDS), [cardsState]);
  const connections = useMemo(() => (connectionsState.status === "ready" ? connectionsState.value.records : NO_CONNECTIONS), [connectionsState]);
  const graph = useMemo(() => buildDiscoveryGraph(cards, connections), [cards, connections]);
  const layout = useMemo(() => computeMapLayout(graph), [graph]);
  const cardsById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const newRefs = useMemo(() => nodesNewSince(graph, since), [graph, since]);

  const selected = isNodeRef(nodeParam) && graph.nodeByRef.has(nodeParam) ? nodeParam : null;
  const selectedNode = selected ? graph.nodeByRef.get(selected) : undefined;
  const openPlace = selected ? null : place;
  const visible = useMemo(() => new Set(graph.nodes.map((node) => node.ref)), [graph]);

  const ready = cardsState.status === "ready" && connectionsState.status === "ready";

  // Remember this visit once the map has been shown, for marking what's new next time.
  useEffect(() => {
    if (ready) updatePreferences({ lastMapVisit: new Date().toISOString() });
  }, [ready]);

  const labelOf = (ref: NodeRef) => graph.nodeByRef.get(ref)?.label ?? ref;

  /** Phones: details open as a sheet over the lower part of the screen, so bring the Map to the top. */
  const bringMapUp = () => {
    if (mode !== "graph" || window.matchMedia("(min-width: 1024px)").matches) return;
    const box = document.getElementById(MAP_CANVAS_ID);
    if (box && box.getBoundingClientRect().top > 24) box.scrollIntoView({ block: "start", behavior: currentMotionLevel() === "off" ? "auto" : "smooth" });
  };

  const select = (ref: NodeRef) => {
    bringMapUp();
    setPlace(null);
    router.replace(mapHref(ref), { scroll: false });
    setAnnouncement(`Showing details for ${labelOf(ref)}.`);
  };

  const selectPlace = (next: MapPlace) => {
    const centerNode = layout.christ.centerNode;
    if (next === "christ" && centerNode) return select(centerNode);
    bringMapUp();
    setPlace(next);
    if (selected) router.replace(mapHref(), { scroll: false });
    const branch = placeBranch(next);
    setAnnouncement(branch ? `Showing ${BRANCH_LABELS[branch]}.` : "Showing Jesus Christ, at the center.");
  };

  const navigate = (ref: NodeRef) => {
    select(ref);
    if (mode === "graph") canvas.current?.centerOn(ref);
    else document.getElementById(listItemId(ref))?.scrollIntoView({ block: "nearest" });
  };

  const navigatePlace = (next: MapPlace) => {
    selectPlace(next);
    if (mode === "graph") canvas.current?.centerOn(next);
    else document.getElementById(listItemId(next))?.scrollIntoView({ block: "nearest" });
    // The panel changes under the button that was pressed: move focus to its new title.
    requestAnimationFrame(() => focusHeading(document.getElementById(PLACE_PANEL_TITLE_ID) ?? document.getElementById(NODE_PANEL_TITLE_ID)));
  };

  const deselect = () => {
    const previous = selected ?? openPlace;
    setPlace(null);
    if (selected) router.replace(mapHref(), { scroll: false });
    setAnnouncement("Details closed.");
    if (!previous) return;
    // Give focus back to what the details belonged to (on the Map or in the list).
    requestAnimationFrame(() => {
      if (mode === "graph") canvas.current?.focusNode(previous);
      else document.getElementById(listItemId(previous))?.focus();
    });
  };

  const openEditor = (value: ConnectionEditor) => {
    setEditorKey((key) => key + 1);
    setEditor(value);
  };

  // The description is about selecting things, so it's left off while the Map is still empty.
  const header = (
    <PageHeader
      title="Discovery Map"
      actions={
        <ButtonLink href={notebookHref()} variant="secondary">
          <NotebookText aria-hidden />
          Open your Notebook
        </ButtonLink>
      }
    />
  );

  if (cardsState.status === "error" || connectionsState.status === "error") {
    const error = cardsState.status === "error" ? cardsState.error : connectionsState.status === "error" ? connectionsState.error : null;
    return (
      <div className="flex flex-col gap-8">
        {header}
        {error && <StorageErrorState error={error} />}
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex flex-col gap-8">
        {header}
        <MapSkeleton />
      </div>
    );
  }

  const unreadable = cardsState.value.unreadable + connectionsState.value.unreadable;
  const missing = nodeParam !== null && selected === null;
  const empty = graph.nodes.length === 0;

  return (
    <div className="flex flex-col gap-6">
      {header}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {unreadable > 0 && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-amber/40 bg-amber-soft px-4 py-3 text-sm text-fg">
          <FileWarning aria-hidden className="mt-0.5 size-4 shrink-0 text-amber" />
          {unreadable === 1 ? "One saved record" : `${unreadable} saved records`} couldn&rsquo;t be read and{" "}
          {unreadable === 1 ? "isn’t" : "aren’t"} on your Map. Nothing has been deleted.
        </p>
      )}

      {missing && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-strong bg-surface px-4 py-3 text-sm text-muted">
          <span>That isn&rsquo;t on your Map yet. It appears once one of your discoveries includes it.</span>
          <Button variant="ghost" size="sm" className="h-11 sm:h-8" onClick={() => router.replace(mapHref(), { scroll: false })}>
            Got it
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl label="View as" options={VIEW_OPTIONS} value={mode} onChange={setMode} className="w-full min-[480px]:w-auto" />
        {newRefs.size > 0 && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <span aria-hidden className="motion-pulse-new inline-block size-2 rounded-full bg-accent" />
            New since your last visit
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div hidden={mode !== "graph"} className="flex flex-col gap-2">
            <MapCanvas
              handle={canvas}
              graph={graph}
              layout={layout}
              visible={visible}
              selected={selected}
              selectedPlace={openPlace}
              newRefs={newRefs}
              initialFocus={initialFocus}
              onSelect={select}
              onSelectPlace={selectPlace}
              onDeselect={deselect}
              describedBy={hintId}
            />
            <p id={hintId} className="text-xs leading-relaxed text-subtle">
              Drag to move, pinch to zoom.
              <span className="sr-only">
                {" "}
                Jesus Christ is at the center, with four branches around Him. With a keyboard, Tab to the map, use the
                arrow keys to move, Enter to see details, Escape to close them, and Home to return to the center.
              </span>
            </p>
          </div>
          {mode === "list" && (
            <MapListView
              graph={graph}
              christ={layout.christ}
              newRefs={newRefs}
              selected={selected}
              selectedPlace={openPlace}
              onSelect={select}
              onSelectPlace={selectPlace}
            />
          )}
          {empty ? (
            <MapEmptyState />
          ) : (
            <div className="flex flex-col gap-3 pt-1">
              <Button
                variant="secondary"
                onClick={() => openEditor({ mode: "create", from: selected })}
                disabled={graph.nodes.length < 2}
                className="h-11 self-start sm:h-10"
              >
                <Plus aria-hidden />
                Add a connection
              </Button>
              <ul aria-label="What hangs on each branch" className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs text-muted min-[480px]:grid-cols-2">
                {MAP_BRANCHES.map((branch) => (
                  <li key={branch} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-fg">{BRANCH_LABELS[branch]}</span>
                    {KINDS_ON[branch].map((kind) => (
                      <span key={kind} className="inline-flex items-center gap-1.5">
                        <KindSwatch kind={kind} className="size-3.5" />
                        {NODE_KIND_LABELS[kind]}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
              <ul aria-label="Line styles" className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
                {EDGE_LEGEND.map(({ style, label }) => (
                  <li key={style} className="inline-flex items-center gap-2">
                    <EdgeSwatch style={style} />
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {selectedNode ? (
          <NodePanel
            key={selectedNode.ref}
            graph={graph}
            node={selectedNode}
            cardsById={cardsById}
            isNew={newRefs.has(selectedNode.ref)}
            onClose={deselect}
            onNavigate={navigate}
            onConnect={(from) => openEditor({ mode: "create", from })}
            onEditConnection={(connection) => openEditor({ mode: "edit", connection })}
            onDeleteConnection={setPendingDelete}
            onCenter={() => navigatePlace("christ")}
            onBranch={(branch) => navigatePlace(branchPlace(branch))}
          />
        ) : (
          <PlacePanel
            key={openPlace ?? "resting"}
            graph={graph}
            christ={layout.christ}
            branch={openPlace ? placeBranch(openPlace) : null}
            newRefs={newRefs}
            resting={openPlace === null}
            onClose={openPlace ? deselect : undefined}
            onCenter={() => navigatePlace("christ")}
            onBranch={(branch) => navigatePlace(branchPlace(branch))}
            onNavigate={navigate}
          />
        )}
      </div>

      <ConnectionDialog
        key={editorKey}
        graph={graph}
        editor={editor}
        onClose={() => setEditor(null)}
        onSaved={(connection, created) => {
          setEditor(null);
          setAnnouncement(created ? "Your connection was added to your Map." : "Your connection was saved.");
          if (!selected) select(connection.from.ref);
        }}
      />
      <DeleteConnectionDialog
        connection={pendingDelete}
        labelFor={(ref) => graph.nodeByRef.get(ref)?.label}
        onClose={() => setPendingDelete(null)}
        onDeleted={() => {
          setPendingDelete(null);
          setAnnouncement("Your connection was deleted.");
          // The button that opened the dialog went with the connection: focus the open panel's heading (or the page's).
          requestAnimationFrame(() => focusHeading(document.getElementById(NODE_PANEL_TITLE_ID) ?? document.querySelector("#main h1")));
        }}
      />
    </div>
  );
}

function focusHeading(heading: Element | null) {
  if (!(heading instanceof HTMLElement)) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function MapEmptyState() {
  return (
    <EmptyState
      icon={Waypoints}
      headingLevel={2}
      title="Your Map grows from your discoveries"
      description="Finish an investigation or save a study, and what you found shows up here, connected."
      action={
        <div className="flex flex-col gap-3 sm:flex-row">
          <ButtonLink href={investigateHref()}>
            <Compass aria-hidden />
            Start an investigation
          </ButtonLink>
          <ButtonLink href={explorerHref()} variant="secondary">
            <BookOpenText aria-hidden />
            Explore scripture
          </ButtonLink>
        </div>
      }
      className="bg-surface py-16"
    />
  );
}

export function MapSkeleton() {
  return (
    <div role="status" aria-label="Loading your Map" className="flex animate-pulse flex-col gap-4">
      <div className="h-24 rounded-xl bg-surface" />
      <div className="h-[min(60dvh,40rem)] min-h-[20rem] rounded-2xl border border-line bg-surface" />
    </div>
  );
}
