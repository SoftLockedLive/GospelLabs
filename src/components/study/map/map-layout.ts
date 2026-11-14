/**
 * Turns a DiscoveryGraph into the drawn Map: Jesus Christ at the center and
 * four branches (see christ-map.ts). The layout is cached by the graph's
 * *structure*, so edits that don't add or remove nodes or edges (such as
 * personal notes on a card) never move anything.
 */
import { layoutChristMap, type ChristMapLayout, type MapBranch } from "@/domain/study/christ-map";
import type { DiscoveryGraph } from "@/domain/study/graph";
import type { Bounds, Point } from "@/domain/study/graph-layout";
import type { NodeRef } from "@/domain/study/vocabulary";
import { wrapLabel } from "./labels";

/** Labels on the Map wrap a little narrower than elsewhere, so neighbors on a ring don't touch. */
export const MAP_LABEL_CHARS = 15;

export interface MapLayout {
  positions: ReadonlyMap<NodeRef, Point>;
  bounds: Bounds;
  /** Each node's wrapped label lines. */
  labels: ReadonlyMap<NodeRef, string[]>;
  /** The center and the branches. */
  christ: ChristMapLayout;
  /** A stable key for this layout's structure. */
  key: string;
}

/** Things on the Map that aren't discoveries: the Savior at the center and the four branches. */
export type MapPlace = "christ" | `branch:${MapBranch}`;
/** Anything that can be focused or selected on the Map. */
export type MapTarget = NodeRef | MapPlace;

export const branchPlace = (branch: MapBranch): MapPlace => `branch:${branch}`;
export const placeBranch = (place: MapPlace): MapBranch | null => (place === "christ" ? null : (place.slice("branch:".length) as MapBranch));
export const isPlace = (target: MapTarget): target is MapPlace => target === "christ" || target.startsWith("branch:");

export function layoutKey(graph: DiscoveryGraph): string {
  const nodes = graph.nodes.map((node) => `${node.ref}=${node.label}@${node.firstSeenAt}`).join("\n");
  const edges = graph.edges.map((edge) => `${edge.kind}:${edge.from}>${edge.to}`).join("\n");
  return `${nodes}\n--\n${edges}`;
}

const cache = new Map<string, MapLayout>();
const CACHE_SIZE = 4;

export function computeMapLayout(graph: DiscoveryGraph): MapLayout {
  const key = layoutKey(graph);
  const cached = cache.get(key);
  if (cached) return cached;

  const christ = layoutChristMap(graph.nodes);
  const labels = new Map<NodeRef, string[]>(graph.nodes.map((node) => [node.ref, wrapLabel(node.label, MAP_LABEL_CHARS)]));
  const layout: MapLayout = { positions: christ.positions, bounds: christ.bounds, labels, christ, key };
  cache.set(key, layout);
  while (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  return layout;
}

/** Where each focusable thing sits: discoveries, the center, and the branch hubs. */
export function targetPositions(layout: MapLayout): Map<MapTarget, Point> {
  const map = new Map<MapTarget, Point>(layout.positions);
  map.set("christ", layout.christ.center);
  for (const branch of Object.values(layout.christ.branches)) map.set(branchPlace(branch.branch), branch.hub);
  return map;
}
