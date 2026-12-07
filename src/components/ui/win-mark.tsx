import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * The win: a green check that pops in with a ring of gold rays flying out once (globals.css, "The win"). For the
 * moment something is solved or finished, never for an ordinary save. Decorative: the words beside it say it.
 */
export function WinMark({ className }: { className?: string }) {
  return (
    <span aria-hidden data-win-mark className={cn("win-mark size-9", className)}>
      {RAYS.map((angle) => (
        <span key={angle} className="win-mark-ray" style={{ "--ray-angle": `${angle}deg` } as React.CSSProperties} />
      ))}
      <span className="win-mark-dot">
        <Check className="size-[55%]" strokeWidth={3.25} />
      </span>
    </span>
  );
}
