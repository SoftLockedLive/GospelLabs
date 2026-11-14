/**
 * Geometry shared by the Discovery Map: points, bounds, and arrow-key
 * navigation between drawn items. Where items sit is decided by
 * christ-map.ts (Jesus Christ at the center, four branches around Him).
 */

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

// --- Keyboard navigation --------------------------------------------------------

export type Direction = "up" | "down" | "left" | "right";

const DIRECTION_VECTORS: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * The node to move to when an arrow key is pressed (screen coordinates: y
 * grows downward). Prefers a connected neighbor in that direction, then the
 * nearest node within 45° of it, then the nearest in that half of the plane.
 */
export function nodeInDirection<T extends string>(
  current: T,
  direction: Direction,
  positions: ReadonlyMap<T, Point>,
  candidates: Iterable<T>,
  neighbors: ReadonlySet<T> = new Set(),
): T | null {
  const origin = positions.get(current);
  if (!origin) return null;
  const { x: ux, y: uy } = DIRECTION_VECTORS[direction];

  type Best = { id: T; score: number } | null;
  let bestNeighbor: Best = null;
  let bestCone: Best = null;
  let bestHalf: Best = null;
  const better = (best: Best, id: T, score: number) =>
    !best || score < best.score || (score === best.score && id < best.id);

  for (const id of candidates) {
    if (id === current) continue;
    const point = positions.get(id);
    if (!point) continue;
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const along = dx * ux + dy * uy;
    if (along <= 0) continue;
    const across = Math.abs(dx * uy - dy * ux);
    const score = along + across * 2;
    // Within 45° either side of the arrow's direction: the four arrows split the plane into quadrants.
    const inCone = across <= along;
    if (inCone && neighbors.has(id) && better(bestNeighbor, id, score)) bestNeighbor = { id, score };
    if (inCone && better(bestCone, id, score)) bestCone = { id, score };
    if (better(bestHalf, id, score)) bestHalf = { id, score };
  }
  return (bestNeighbor ?? bestCone ?? bestHalf)?.id ?? null;
}
