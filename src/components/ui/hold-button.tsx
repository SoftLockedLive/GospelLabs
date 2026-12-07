"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { buttonClasses } from "./button";

interface HoldButtonProps {
  /** Runs once the button has been held for `duration`. */
  onConfirm: () => void;
  children: ReactNode;
  /** Shown while it's being held. */
  holdingLabel?: ReactNode;
  duration?: number;
  disabled?: boolean;
  className?: string;
}

/**
 * Hold to confirm, for what can't be undone (deleting an account). A press fills the button from the left; letting
 * go early empties it again and nothing happens. Holding Enter or Space works the same. A screen reader's activate
 * (a click with no press before it) confirms at once: the dialog around it has already asked.
 */
export function HoldButton({ onConfirm, children, holdingLabel = "Keep holding…", duration = 1000, disabled, className }: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);
  const pressed = useRef(false);

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  const start = () => {
    if (disabled || timer.current !== null) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onConfirm();
    }, duration);
  };
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    pressed.current = true;
    if (!event.repeat) start();
  };
  const onKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    pressed.current = false;
    stop();
  };
  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    // A pointer or key press is handled by holding; only an assistive technology's activate gets here bare.
    if (pressed.current || event.detail > 0) {
      pressed.current = false;
      return;
    }
    if (!disabled) onConfirm();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      data-holding={holding || undefined}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        pressed.current = true;
        start();
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={stop}
      onClick={onClick}
      className={cn(buttonClasses({ variant: "danger" }), "relative touch-none overflow-hidden [-webkit-touch-callout:none]", className)}
    >
      <span
        aria-hidden
        className="absolute inset-0 origin-left bg-danger/20"
        style={{
          transform: `scaleX(${holding ? 1 : 0})`,
          transition: `transform ${holding ? duration : 200}ms ${holding ? "linear" : "var(--ease-snap)"}`,
        }}
      />
      <span className="relative inline-flex items-center gap-2">{holding ? holdingLabel : children}</span>
    </button>
  );
}
