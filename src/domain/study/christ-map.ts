/**
 * The Discovery Map's shape: Jesus Christ at the center, and four branches
 * reaching out from Him. Every discovery hangs on one branch, by what it is:
 *
 *   His word        scripture                     (up)
 *   His character   Christlike attributes         (right)
 *   What He taught  gospel concepts, vocabulary   (down)
 *   Your questions  questions, investigations     (left)
 *
 * The branches never move, so a learner learns where things live. Along a
 * branch, items fill rings outward in the order they were first found (like a
 * tree's rings): the earliest sit nearest the Savior, and a new discovery is
 * added at the edge without moving anything already there. The concept
 * "Jesus Christ", if a card names it, *is* the center.
 *
 * Pure and deterministic: the same graph always gives the same picture.
 */
import type { Bounds, Point } from "./graph-layout";
import type { GraphNode } from "./graph";
import type { NodeKind, NodeRef } from "./vocabulary";

export const MAP_BRANCHES = ["word", "character", "taught", "questions"] as const;
export type MapBranch = (typeof MAP_BRANCHES)[number];

export const BRANCH_LABELS: Record<MapBranch, string> = {
  word: "His word",
  character: "His character",
  taught: "What He taught",
  questions: "Your questions",
};

export const BRANCH_OF_KIND: Record<NodeKind, MapBranch> = {
  scripture: "word",
  attribute: "character",
  concept: "taught",
  vocabulary: "taught",
  question: "questions",
  investigation: "questions",
};

/** The Map node that is the center itself when a card names it. */
export const CENTER_REF: NodeRef = "concept:jesus-christ";

/** Screen directions (y grows downward): up, right, down, left. */
const BRANCH_ANGLE: Record<MapBranch, number> = { word: -90, character: 0, taught: 90, questions: 180 };
/**
 * Half of each branch's sector, in degrees. The tall branches (up and down) get more room on a phone. A branch
 * fans out to its sector's edge, less half an item's spacing, so neighboring branches never touch.
 */
const BRANCH_SECTOR: Record<MapBranch, number> = { word: 50, character: 40, taught: 50, questions: 40 };

export const CHRIST_RADIUS = 26;
export const HUB_DISTANCE = 100;
/** The side branches' names are wider, so their hubs sit a little further out. */
const HUB_DISTANCE_SIDE = 128;
export const FIRST_RING = 196;
export const RING_GAP = 76;
/** Distance between neighbors on a ring, in layout units (room for a two-line label). */
export const ITEM_SPACING = 88;

export interface BranchRing {
  radius: number;
  /** Start and end angle of the drawn arc, in degrees (always includes the branch's own angle). */
  from: number;
  to: number;
}

export interface BranchLayout {
  branch: MapBranch;
  label: string;
  angle: number;
  hub: Point;
  /** Items on this branch, in the order they were found. */
  refs: NodeRef[];
  /** The rings in use, innermost first. */
  rings: BranchRing[];
  /** End of the branch's spine (the outermost ring at the branch's angle, or the hub when empty). */
  tip: Point;
  /** Bounds of the branch's items (with room for labels), or of the hub when empty. */
  bounds: Bounds;
}

export interface ChristMapLayout {
  center: Point;
  /** Whether a card names Jesus Christ, so the center opens that concept's details. */
  centerNode: NodeRef | null;
  branches: Record<MapBranch, BranchLayout>;
  /** Every item's position (the center node, when present, is at the center). */
  positions: Map<NodeRef, Point>;
  /** Which branch each item hangs on. */
  branchOf: Map<NodeRef, MapBranch>;
  bounds: Bounds;
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const round = (value: number) => Math.round(value * 10) / 10 || 0;
const polar = (radius: number, degrees: number): Point => ({ x: round(radius * Math.cos(toRadians(degrees))), y: round(radius * Math.sin(toRadians(degrees))) });

/** How far a branch fans out on a ring of this radius, in degrees: its whole width, edge to edge. */
export function branchSpan(radius: number, sectorHalf: number, spacing = ITEM_SPACING): number {
  const margin = ((spacing / 2 / radius) * 180) / Math.PI;
  return Math.max(0, 2 * (sectorHalf - margin));
}

/** How many items fit on a ring of this radius in a span. */
export function ringCapacity(radius: number, spanDegrees: number, spacing = ITEM_SPACING): number {
  return Math.max(1, Math.floor((toRadians(spanDegrees) * radius) / spacing) + 1);
}

/**
 * The order a ring's slots are used: the one nearest the spine first, then outward, alternating sides. A new
 * item takes the next free slot, so nothing already on the ring ever moves.
 */
export function slotOrder(capacity: number): number[] {
  const middle = (capacity - 1) / 2;
  return Array.from({ length: capacity }, (_, i) => i).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || b - a);
}

/** Order on a branch: when first found, then by label, then by ref, so ties are stable. */
export function compareByFound(a: Pick<GraphNode, "firstSeenAt" | "label" | "ref">, b: Pick<GraphNode, "firstSeenAt" | "label" | "ref">): number {
  const ta = Date.parse(a.firstSeenAt) || 0;
  const tb = Date.parse(b.firstSeenAt) || 0;
  return ta - tb || a.label.localeCompare(b.label, "en", { sensitivity: "base" }) || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0);
}

/** Room around an item's center for its shape and label, for bounds. */
const ITEM_HALF_WIDTH = 52;
const ITEM_BELOW = 44;
const ITEM_ABOVE = 20;

function emptyBounds(): Bounds {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function grow(bounds: Bounds, point: Point, left: number, top: number, right: number, bottom: number) {
  bounds.minX = Math.min(bounds.minX, point.x - left);
  bounds.minY = Math.min(bounds.minY, point.y - top);
  bounds.maxX = Math.max(bounds.maxX, point.x + right);
  bounds.maxY = Math.max(bounds.maxY, point.y + bottom);
}

export function layoutChristMap(nodes: readonly Pick<GraphNode, "ref" | "kind" | "label" | "firstSeenAt">[]): ChristMapLayout {
  const center: Point = { x: 0, y: 0 };
  const positions = new Map<NodeRef, Point>();
  const branchOf = new Map<NodeRef, MapBranch>();
  const centerNode = nodes.some((node) => node.ref === CENTER_REF) ? CENTER_REF : null;
  if (centerNode) positions.set(centerNode, center);

  const bounds = emptyBounds();
  grow(bounds, center, 60, CHRIST_RADIUS + 8, 60, CHRIST_RADIUS + 30);

  const branches = {} as Record<MapBranch, BranchLayout>;
  for (const branch of MAP_BRANCHES) {
    const angle = BRANCH_ANGLE[branch];
    const hub = polar(branch === "character" || branch === "questions" ? HUB_DISTANCE_SIDE : HUB_DISTANCE, angle);
    const members = nodes.filter((node) => node.ref !== CENTER_REF && BRANCH_OF_KIND[node.kind] === branch).sort(compareByFound);
    const branchBounds = emptyBounds();
    grow(branchBounds, hub, 64, 22, 64, 22);

    const rings: BranchRing[] = [];
    let placed = 0;
    for (let ring = 0; placed < members.length; ring++) {
      const radius = FIRST_RING + ring * RING_GAP;
      const span = branchSpan(radius, BRANCH_SECTOR[branch]);
      const capacity = ringCapacity(radius, span);
      const count = Math.min(capacity, members.length - placed);
      const step = capacity > 1 ? span / (capacity - 1) : 0;
      const slots = slotOrder(capacity).slice(0, count);
      const angles = slots.map((slot) => angle - span / 2 + step * slot);
      if (capacity === 1) angles[0] = angle;
      slots.forEach((_, i) => {
        const node = members[placed + i];
        const point = polar(radius, angles[i]);
        positions.set(node.ref, point);
        branchOf.set(node.ref, branch);
        grow(branchBounds, point, ITEM_HALF_WIDTH, ITEM_ABOVE, ITEM_HALF_WIDTH, ITEM_BELOW);
      });
      rings.push({ radius, from: Math.min(angle, ...angles), to: Math.max(angle, ...angles) });
      placed += count;
    }

    const tip = rings.length ? polar(rings.at(-1)!.radius, angle) : hub;
    branches[branch] = { branch, label: BRANCH_LABELS[branch], angle, hub, refs: members.map((node) => node.ref), rings, tip, bounds: branchBounds };
    bounds.minX = Math.min(bounds.minX, branchBounds.minX);
    bounds.minY = Math.min(bounds.minY, branchBounds.minY);
    bounds.maxX = Math.max(bounds.maxX, branchBounds.maxX);
    bounds.maxY = Math.max(bounds.maxY, branchBounds.maxY);
  }

  return { center, centerNode, branches, positions, branchOf, bounds };
}

/** The part of the Map to show first: the Savior, the four branches, and the first ring, never the whole of a large Map. */
export function openingBounds(layout: Pick<ChristMapLayout, "bounds">, reach = FIRST_RING + ITEM_BELOW + 12): Bounds {
  const { bounds } = layout;
  return {
    minX: Math.max(bounds.minX, -reach),
    minY: Math.max(bounds.minY, -reach),
    maxX: Math.min(bounds.maxX, reach),
    maxY: Math.min(bounds.maxY, reach),
  };
}

/** An SVG arc path along a ring, from one angle to another (degrees). */
export function arcPath(radius: number, from: number, to: number): string {
  const a = polar(radius, from);
  const b = polar(radius, to);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  return `M${a.x} ${a.y}A${radius} ${radius} 0 ${large} 1 ${b.x} ${b.y}`;
}
