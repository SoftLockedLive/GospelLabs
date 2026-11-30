import { describe, expect, it } from "vitest";
import { packExplorationId } from "@/domain/daily/packs";
import { keepPlaying, type PackSummary } from "./keep-playing";

const pack = (id: string, count: number): PackSummary => ({
  id,
  title: id.toUpperCase(),
  puzzles: Array.from({ length: count }, (_, i) => ({ id: `${id}-${i + 1}`, type: "who-am-i" as const, title: `${id} ${i + 1}` })),
});
const solved = (packId: string, ...ids: string[]) => ({ id: packExplorationId(packId), completedActivities: ids });
const ids = (items: ReturnType<typeof keepPlaying>) => items.map((item) => item.puzzle.id);

describe("keepPlaying", () => {
  const packs = [pack("a", 3), pack("b", 3), pack("c", 3)];

  it("offers one puzzle from each pack in turn", () => {
    expect(ids(keepPlaying(packs, []))).toEqual(["a-1", "b-1", "c-1"]);
  });

  it("skips solved puzzles and puts a started pack first", () => {
    expect(ids(keepPlaying(packs, [solved("c", "c-1")]))).toEqual(["c-2", "a-1", "b-1"]);
  });

  it("takes more than one from a pack when the others are done", () => {
    const records = [solved("a", "a-1", "a-2", "a-3"), solved("b", "b-1", "b-2", "b-3"), solved("c", "c-2")];
    expect(ids(keepPlaying(packs, records))).toEqual(["c-1", "c-3"]);
  });

  it("is empty when every pack puzzle is solved, or there are no packs", () => {
    const all = packs.map((item) => solved(item.id, ...item.puzzles.map((puzzle) => puzzle.id)));
    expect(keepPlaying(packs, all)).toEqual([]);
    expect(keepPlaying([], [])).toEqual([]);
  });

  it("ignores solved ids no longer in the pack", () => {
    expect(ids(keepPlaying([pack("a", 2)], [solved("a", "gone")]))).toEqual(["a-1", "a-2"]);
  });

  it("carries the pack for the link", () => {
    expect(keepPlaying(packs, [], 1)[0]).toEqual({ pack: { id: "a", title: "A" }, puzzle: packs[0].puzzles[0] });
  });
});
