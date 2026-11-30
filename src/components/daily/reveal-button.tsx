"use client";

/**
 * "Show me the answer". On today's puzzle it asks once more first, since it ends the day's puzzle for
 * good; in practice it shows the answer at once.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function RevealButton({ confirm, onReveal, className }: { confirm: boolean; onReveal: () => void; className?: string }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="ghost" className={className} onClick={() => (confirm ? setAsking(true) : onReveal())}>
        Show me the answer
      </Button>
    );
  }
  return (
    <div role="group" aria-label="Show the answer?" className={cn("motion-reveal flex flex-wrap items-center gap-x-3 gap-y-2", className)}>
      <p className="text-sm text-muted">This ends today’s puzzle.</p>
      <Button variant="secondary" autoFocus onClick={onReveal}>
        Show the answer
      </Button>
      <Button variant="ghost" onClick={() => setAsking(false)}>
        Keep trying
      </Button>
    </div>
  );
}
