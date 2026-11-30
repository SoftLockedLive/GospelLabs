/**
 * A passage theme. In a list it's plain muted text (ThemeLine); where it can be chosen, a neutral pill (THEME_SELECTED).
 * Themes don't get their Map node colors here: that was a second colour family beside the one ink accent.
 */
import { cn } from "@/lib/cn";

/** A chosen theme among several pills: neutral, like any other chosen pill. */
export const THEME_SELECTED = "border-line-strong bg-surface-raised text-fg";

/** Themes as one muted line of text: "Grace · Hope". */
export function ThemeLine({ labels, className }: { labels: readonly string[]; className?: string }) {
  if (labels.length === 0) return null;
  return <span className={cn("text-sm text-muted", className)}>{labels.join(" · ")}</span>;
}
