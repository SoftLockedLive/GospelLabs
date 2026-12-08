"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatReleaseDate, ReleaseList } from "@/components/release/release-list";
import { Sheet } from "@/components/ui/sheet";
import { displayVersion, isAnnounced } from "@/domain/changelog";
import { CHANGELOG } from "@/lib/release-state";

/**
 * What's new, at the bottom of Home: the latest announced release (from the changelog, like the What's new card
 * and Settings › About), opening its notes in a sheet. Patches aren't announced, so they don't show here either.
 */
export function WhatsNewRow() {
  const [open, setOpen] = useState(false);
  const latest = CHANGELOG.releases.find(isAnnounced);
  if (!latest) return null;
  return (
    <section aria-labelledby="home-whats-new-heading">
      <h2 id="home-whats-new-heading" className="border-b-[1.5px] border-line pb-1 font-hand text-2xl font-semibold text-fg">
        What&rsquo;s new
      </h2>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="group flex min-h-16 w-full max-w-xl items-center gap-4 border-b border-line py-3 text-left hover:bg-surface-raised lg:max-w-none"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">
            {displayVersion(latest.version)} · {latest.title}
          </span>
          <span className="block text-sm text-muted">{formatReleaseDate(latest.date)}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`What’s new in ${displayVersion(latest.version)}`}
        footer={
          <Link href="/settings/about" className="inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-accent hover:text-accent-strong">
            Earlier updates
          </Link>
        }
      >
        <ReleaseList releases={[latest]} showMeta={false} />
      </Sheet>
    </section>
  );
}
