import { describe, expect, it } from "vitest";
import {
  BRANCH_OF_KIND,
  CENTER_REF,
  FIRST_RING,
  HUB_DISTANCE,
  ITEM_SPACING,
  layoutChristMap,
  MAP_BRANCHES,
  openingBounds,
  ringCapacity,
  branchSpan,
  slotOrder,
  type MapBranch,
} from "./christ-map";
import { NODE_KINDS, type NodeKind, type NodeRef } from "./vocabulary";

type Item = { ref: NodeRef; kind: NodeKind; label: string; firstSeenAt: string };

const item = (kind: NodeKind, id: string, day = 1, label = id): Item => ({
  ref: `${kind}:${id}` as NodeRef,
  kind,
  label,
  firstSeenAt: new Date(Date.UTC(2026, 9, day)).toISOString(),
});

/** A learner with `count` discoveries spread over every kind, found a day apart. */
function learner(count: number): Item[] {
  return Array.from({ length: count }, (_, i) => item(NODE_KINDS[i % NODE_KINDS.length], `thing-${i}`, 1 + (i % 28)));
}

const angleOf = (p: { x: number; y: number }) => (Math.atan2(p.y, p.x) * 180) / Math.PI;
const BRANCH_DIRECTION: Record<MapBranch, number> = { word: -90, character: 0, taught: 90, questions: 180 };
const angularGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe("layoutChristMap", () => {
  it("puts Jesus Christ at the center, with all four branches even before anything is found", () => {
    const layout = layoutChristMap([]);
    expect(layout.center).toEqual({ x: 0, y: 0 });
    expect(layout.centerNode).toBeNull();
    expect(layout.positions.size).toBe(0);
    for (const branch of MAP_BRANCHES) {
      const { hub, refs, rings } = layout.branches[branch];
      expect(Math.hypot(hub.x, hub.y)).toBeGreaterThanOrEqual(HUB_DISTANCE - 0.1);
      expect(Math.hypot(hub.x, hub.y)).toBeLessThan(FIRST_RING - 40);
      expect(angularGap(angleOf(hub), BRANCH_DIRECTION[branch])).toBeLessThan(0.5);
      expect(refs).toEqual([]);
      expect(rings).toEqual([]);
    }
  });

  it("hangs a single discovery on its branch, right on the spine", () => {
    const layout = layoutChristMap([item("scripture", "john-11-32-36")]);
    const point = layout.positions.get("scripture:john-11-32-36");
    expect(point).toEqual({ x: 0, y: -FIRST_RING });
    expect(layout.branchOf.get("scripture:john-11-32-36")).toBe("word");
    expect(layout.branches.word.refs).toEqual(["scripture:john-11-32-36"]);
  });

  it("puts every kind on its branch: word, character, what He taught, your questions", () => {
    expect(BRANCH_OF_KIND).toEqual({
      scripture: "word",
      attribute: "character",
      concept: "taught",
      vocabulary: "taught",
      question: "questions",
      investigation: "questions",
    });
    const layout = layoutChristMap(learner(60));
    for (const [ref, point] of layout.positions) {
      const branch = layout.branchOf.get(ref)!;
      expect(angularGap(angleOf(point), BRANCH_DIRECTION[branch])).toBeLessThanOrEqual(60);
    }
  });

  it("makes the concept “Jesus Christ” the center itself", () => {
    const layout = layoutChristMap([item("concept", "jesus-christ", 1, "Jesus Christ"), item("concept", "atonement", 2)]);
    expect(layout.centerNode).toBe(CENTER_REF);
    expect(layout.positions.get(CENTER_REF)).toEqual({ x: 0, y: 0 });
    expect(layout.branches.taught.refs).toEqual(["concept:atonement"]);
    expect(layout.branchOf.has(CENTER_REF)).toBe(false);
  });

  it("places every discovery exactly once, a hundred of them too", () => {
    const nodes = learner(100);
    const layout = layoutChristMap(nodes);
    expect(layout.positions.size).toBe(100);
    const total = MAP_BRANCHES.reduce((sum, branch) => sum + layout.branches[branch].refs.length, 0);
    expect(total).toBe(100);
  });

  it("never lets two items crowd each other", () => {
    const points = [...layoutChristMap(learner(100)).positions.values()];
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        expect(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)).toBeGreaterThanOrEqual(ITEM_SPACING * 0.75);
      }
    }
  });

  it("keeps the earliest discoveries nearest the Savior", () => {
    const layout = layoutChristMap([item("scripture", "c", 3), item("scripture", "a", 1), item("scripture", "b", 2)]);
    expect(layout.branches.word.refs).toEqual(["scripture:a", "scripture:b", "scripture:c"]);
    const many = layoutChristMap(Array.from({ length: 20 }, (_, i) => item("scripture", `s${i}`, i + 1)));
    const radius = (ref: NodeRef) => Math.hypot(many.positions.get(ref)!.x, many.positions.get(ref)!.y);
    const refs = many.branches.word.refs;
    for (let i = 1; i < refs.length; i++) expect(radius(refs[i])).toBeGreaterThanOrEqual(radius(refs[i - 1]) - 0.1);
  });

  it("adds a new discovery without moving anything already on the Map", () => {
    const before = learner(37);
    const after = [...before, item("scripture", "newest", 29), item("attribute", "mercy", 30)];
    const first = layoutChristMap(before);
    const second = layoutChristMap(after);
    for (const [ref, point] of first.positions) expect(second.positions.get(ref)).toEqual(point);
  });

  it("is the same whatever order the nodes arrive in", () => {
    const nodes = learner(45);
    const a = layoutChristMap(nodes);
    const b = layoutChristMap([...nodes].reverse());
    expect(Object.fromEntries(b.positions)).toEqual(Object.fromEntries(a.positions));
  });

  it("fills rings outward, using each ring's room before starting the next", () => {
    const layout = layoutChristMap(Array.from({ length: 12 }, (_, i) => item("scripture", `s${i}`, i + 1)));
    const { rings } = layout.branches.word;
    expect(rings[0].radius).toBe(FIRST_RING);
    expect(layout.branches.word.refs.length).toBe(12);
    const firstCapacity = ringCapacity(FIRST_RING, branchSpan(FIRST_RING, 50));
    const onFirst = [...layout.positions.values()].filter((p) => Math.abs(Math.hypot(p.x, p.y) - FIRST_RING) < 0.5).length;
    expect(onFirst).toBe(firstCapacity);
  });

  it("uses a ring's slots nearest the spine first, alternating sides", () => {
    expect(slotOrder(1)).toEqual([0]);
    expect(slotOrder(4)).toEqual([2, 1, 3, 0]);
    expect(slotOrder(5)).toEqual([2, 3, 1, 4, 0]);
  });

  it("opens on the Savior and the nearest rings, not the whole of a large Map", () => {
    const layout = layoutChristMap(learner(100));
    const opening = openingBounds(layout);
    expect(opening.maxX - opening.minX).toBeLessThan(layout.bounds.maxX - layout.bounds.minX);
    expect(opening.minX).toBeLessThan(0);
    expect(opening.maxX).toBeGreaterThan(0);
    expect(opening.minY).toBeLessThan(-FIRST_RING);
    const small = layoutChristMap(learner(3));
    expect(openingBounds(small)).toEqual(small.bounds);
  });
});
