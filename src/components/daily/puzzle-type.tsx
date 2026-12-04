/**
 * Each daily puzzle type's identity (game look trial): an icon and a muted tint (`--puzzle-*` in
 * globals.css). The mark is the type's badge, like a game's level icon: the tint's soft fill with the
 * icon in the tint. It always sits beside the type's name, so it never carries meaning on its own.
 */
import { DoorOpen, Grid3x3, ScanSearch, WholeWord, UserRoundSearch, type LucideIcon } from "lucide-react";
import type { DailyType } from "@/domain/daily/schema";
import { cn } from "@/lib/cn";

export const PUZZLE_TYPE_ICONS: Record<DailyType, LucideIcon> = {
  "who-am-i": UserRoundSearch,
  "verse-wordle": WholeWord,
  "verse-detective": ScanSearch,
  connections: Grid3x3,
  "escape-room": DoorOpen,
};

const SIZES = {
  sm: "size-10 rounded-lg [&_svg]:size-5",
  md: "size-12 rounded-xl [&_svg]:size-6",
  lg: "size-14 rounded-xl [&_svg]:size-7",
} as const;

/** The type's badge. Decorative: the type's name is always written next to it. */
export function PuzzleTypeMark({ type, size = "md", className }: { type: DailyType; size?: keyof typeof SIZES; className?: string }) {
  const Icon = PUZZLE_TYPE_ICONS[type];
  return (
    <span
      aria-hidden
      data-puzzle-type={type}
      className={cn("inline-flex shrink-0 items-center justify-center border-2 border-puzzle/25 bg-puzzle-soft text-puzzle", SIZES[size], className)}
    >
      <Icon strokeWidth={2.25} />
    </span>
  );
}
