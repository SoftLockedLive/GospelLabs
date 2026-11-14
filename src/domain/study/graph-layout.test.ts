import { describe, expect, it } from "vitest";
import { nodeInDirection, type Point } from "./graph-layout";

describe("nodeInDirection", () => {
  const positions = new Map<string, Point>([
    ["center", { x: 0, y: 0 }],
    ["right-near", { x: 100, y: 10 }],
    ["right-far", { x: 300, y: 0 }],
    ["up", { x: 10, y: -120 }],
    ["down-left", { x: -80, y: 150 }],
    ["left-steep", { x: -20, y: -200 }],
  ]);
  const all = [...positions.keys()];

  it("moves to the nearest node in the arrow's direction", () => {
    expect(nodeInDirection("center", "right", positions, all)).toBe("right-near");
    expect(nodeInDirection("center", "up", positions, all)).toBe("up");
    expect(nodeInDirection("center", "down", positions, all)).toBe("down-left");
  });

  it("prefers a connected neighbor in that direction", () => {
    expect(nodeInDirection("center", "right", positions, all, new Set(["right-far"]))).toBe("right-far");
  });

  it("falls back to the half-plane when nothing lies within 45°", () => {
    // Only "left-steep" (mostly up) and "down-left" (mostly down) lie to the left.
    expect(nodeInDirection("center", "left", positions, all)).toBe("down-left");
  });

  it("returns null when nothing lies that way, or the node is unknown", () => {
    expect(nodeInDirection("right-far", "right", positions, all)).toBeNull();
    expect(nodeInDirection("ghost", "left", positions, all)).toBeNull();
  });

  it("only considers the candidates given", () => {
    expect(nodeInDirection("center", "right", positions, ["center", "right-far"])).toBe("right-far");
  });
});
