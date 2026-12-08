import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "soft" | "ghost" | "link" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "motion-press inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors select-none disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-strong disabled:hover:bg-accent aria-disabled:hover:bg-accent",
  secondary:
    "border border-line-strong bg-surface text-fg hover:border-fg/60 hover:bg-surface-raised disabled:hover:border-line-strong disabled:hover:bg-surface",
  /** Retired in 3.0 (a tinted button read as a second accent); kept so older call sites render as secondary. */
  soft: "border border-line-strong bg-surface text-fg hover:border-fg/60 hover:bg-surface-raised disabled:hover:border-line-strong disabled:hover:bg-surface",
  ghost: "text-muted hover:bg-surface-raised hover:text-fg disabled:hover:bg-transparent disabled:hover:text-muted",
  /** A quiet action in the accent color, like a link: "Need a hint?", "Edit", "Write in your journal". */
  link: "text-accent underline decoration-accent/35 decoration-[1.5px] underline-offset-4 hover:text-accent-strong hover:decoration-accent disabled:hover:bg-transparent",
  danger:
    "border border-danger/40 text-danger hover:bg-danger-soft disabled:hover:bg-transparent",
};

/**
 * md grows to 44px on touch screens; lg is always at least 48px. sm stays 32px to look at, but on touch screens an
 * invisible strip makes it 44px tall to hit.
 */
const sizes: Record<Size, string> = {
  sm: "relative h-8 px-3 text-sm pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:top-1/2 pointer-coarse:before:h-11 pointer-coarse:before:-translate-y-1/2 pointer-coarse:before:content-['']",
  md: "h-10 px-4 text-base pointer-coarse:h-11",
  lg: "h-12 px-5 text-base",
};

interface StyleProps {
  variant?: Variant;
  size?: Size;
}

export function buttonClasses({ variant = "primary", size = "md" }: StyleProps = {}): string {
  return cn(base, variants[variant], sizes[size]);
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & StyleProps) {
  return <button type={type} className={cn(buttonClasses({ variant, size }), className)} {...props} />;
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & StyleProps) {
  return <Link className={cn(buttonClasses({ variant, size }), className)} {...props} />;
}
