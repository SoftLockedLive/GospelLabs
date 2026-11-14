"use client";

import { ProvenanceLabel } from "@/components/study/shared/provenance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BRANCH_LABELS, MAP_BRANCHES, type ChristMapLayout } from "@/domain/study/christ-map";
import type { DiscoveryGraph, GraphEdge, GraphNode } from "@/domain/study/graph";
import type { NodeRef } from "@/domain/study/vocabulary";
import { cn } from "@/lib/cn";
import { edgeSentenceText, orderedEdges } from "./describe";
import { branchPlace, type MapPlace, type MapTarget } from "./map-layout";
import { KindSwatch } from "./node-style";

interface MapListViewProps {
  graph: DiscoveryGraph;
  christ: ChristMapLayout;
  newRefs: ReadonlySet<NodeRef>;
  selected: NodeRef | null;
  selectedPlace?: MapPlace | null;
  onSelect: (ref: NodeRef) => void;
  onSelectPlace?: (place: MapPlace) => void;
}

export const listItemId = (target: MapTarget) => `map-list-${target.replace(":", "-")}`;

/**
 * The same Map as an outline, in the same shape: Jesus Christ first, then each branch with what hangs on it, in
 * the order it was found, and each item's connections in words.
 */
export function MapListView({ graph, christ, newRefs, selected, selectedPlace = null, onSelect, onSelectPlace = () => {} }: MapListViewProps) {
  const centerNode = christ.centerNode ? graph.nodeByRef.get(christ.centerNode) : undefined;
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="map-list-christ" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="map-list-christ" className="font-serif text-xl font-semibold text-fg">
            Jesus Christ
          </h2>
          {!centerNode && (
            <PlaceButton id={listItemId("christ")} label="Jesus Christ" current={selectedPlace === "christ"} onClick={() => onSelectPlace("christ")} />
          )}
        </div>
        {centerNode && (
          <ul className="grid grid-cols-1 gap-3">
            <NodeItem graph={graph} node={centerNode} isNew={newRefs.has(centerNode.ref)} selected={selected} onSelect={onSelect} />
          </ul>
        )}
      </section>

      {MAP_BRANCHES.map((branch) => {
        const place = branchPlace(branch);
        const nodes = christ.branches[branch].refs.flatMap((ref) => graph.nodeByRef.get(ref) ?? []);
        return (
          <section key={branch} aria-labelledby={`map-list-${branch}`} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id={`map-list-${branch}`} className="text-heading font-semibold text-fg">
                {BRANCH_LABELS[branch]}
              </h2>
              <PlaceButton id={listItemId(place)} label={BRANCH_LABELS[branch]} current={selectedPlace === place} onClick={() => onSelectPlace(place)} />
            </div>
            {nodes.length === 0 ? (
              <p className="text-sm text-muted">Nothing here yet.</p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                {nodes.map((node) => (
                  <NodeItem key={node.ref} graph={graph} node={node} isNew={newRefs.has(node.ref)} selected={selected} onSelect={onSelect} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function PlaceButton({ id, label, current, onClick }: { id: string; label: string; current: boolean; onClick: () => void }) {
  return (
    <Button
      id={id}
      variant="secondary"
      size="sm"
      className="h-11 shrink-0 sm:h-9"
      aria-label={`Details for ${label}`}
      aria-current={current ? "true" : undefined}
      onClick={onClick}
    >
      Details
    </Button>
  );
}

function NodeItem({
  graph,
  node,
  isNew,
  selected,
  onSelect,
}: {
  graph: DiscoveryGraph;
  node: GraphNode;
  isNew: boolean;
  selected: NodeRef | null;
  onSelect: (ref: NodeRef) => void;
}) {
  const edges = orderedEdges(graph, node);
  return (
    <li className={cn("rounded-xl border bg-surface p-4", node.ref === selected ? "border-accent/60" : "border-line")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-start gap-2 font-medium break-words text-fg">
            <KindSwatch kind={node.kind} className="mt-1" />
            {node.label}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-subtle">
            {node.cardIds.length === 0
              ? "From a connection you made"
              : `In ${node.cardIds.length} ${node.cardIds.length === 1 ? "discovery" : "discoveries"}`}
            {isNew && <Badge tone="accent">New</Badge>}
          </p>
        </div>
        <Button
          id={listItemId(node.ref)}
          variant="secondary"
          size="sm"
          className="h-11 shrink-0 sm:h-9"
          aria-label={`Details for ${node.label}`}
          aria-current={node.ref === selected ? "true" : undefined}
          onClick={() => onSelect(node.ref)}
        >
          Details
        </Button>
      </div>
      {edges.length > 0 && (
        <ul aria-label={`Connections of ${node.label}`} className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
          {edges.map((edge) => (
            <li key={edge.id} className="flex flex-col gap-0.5 text-sm">
              <span className="leading-relaxed text-fg">{edgeSentenceText(graph, edge)}</span>
              <EdgeProvenance edge={edge} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function EdgeProvenance({ edge }: { edge: GraphEdge }) {
  if (edge.style === "explored") return <span className="text-xs text-subtle">Explored together</span>;
  return <ProvenanceLabel provenance={edge.style} />;
}
