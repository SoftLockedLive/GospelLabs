"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { NAV_GROUPS, SETTINGS_ITEM, TAB_ITEMS, activeNavHref, isNavItemActive, type NavItem } from "./nav-items";

// --- Sidebar (large screens) --------------------------------------------------------

/** The grouped sidebar navigation. Reads the current path to mark the active item. */
export function SidebarNav() {
  return <SidebarNavList pathname={usePathname()} />;
}

/** The sidebar without an active item; also the Suspense fallback. */
export function SidebarNavList({ pathname }: { pathname: string | null }) {
  const baseId = useId();
  // One item is current across the whole sidebar: Guided studies on /investigate, not Study as well.
  const active = pathname === null ? undefined : activeNavHref(NAV_GROUPS.flatMap((group) => group.items), pathname);
  return (
    <div className="flex flex-col gap-6">
      {NAV_GROUPS.map((group) => {
        // Group names are not headings, so they don't add to each page's outline. The main places need no name on screen.
        const labelId = `${baseId}-${group.id}`;
        const main = group.id === "main";
        return (
          <div key={group.id}>
            {!main && (
              <p id={labelId} className="mb-1 px-3 text-[13px] font-semibold text-subtle">
                {group.label}
              </p>
            )}
            <ul aria-labelledby={main ? undefined : labelId} aria-label={main ? group.label : undefined} className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <SidebarLink item={item} active={item.href === active} />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-base transition-colors",
        active ? "bg-surface-sunken font-bold text-fg underline decoration-margin decoration-2 underline-offset-4" : "text-fg hover:bg-surface-raised",
      )}
    >
      <Icon aria-hidden className={cn("size-[1.125rem] shrink-0 transition-colors", active ? "text-fg" : "text-muted group-hover:text-fg")} />
      {item.label}
    </Link>
  );
}

// --- Settings, in the corner ---------------------------------------------------------

/** The Settings icon: beside the wordmark in the sidebar, and in the top corner of each main place on phones. */
export function SettingsCornerLink({ pathname, className }: { pathname: string | null; className?: string }) {
  const active = pathname !== null && isNavItemActive(SETTINGS_ITEM, pathname);
  return (
    <Link
      href={SETTINGS_ITEM.href}
      aria-label="Settings"
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors",
        active ? "bg-surface-sunken text-fg" : "text-muted hover:bg-surface-raised hover:text-fg",
        className,
      )}
    >
      <Settings aria-hidden className="size-[1.375rem]" strokeWidth={active ? 2 : 1.75} />
    </Link>
  );
}

/** The sidebar's Settings icon, reading the current path. */
export function SidebarSettings() {
  return <SettingsCornerLink pathname={usePathname()} />;
}

/** Pages that are a tab's own page; on phones they show the Settings icon in their top corner. */
const CORNER_PAGES = new Set(TAB_ITEMS.map((item) => item.href));

/** The phone and tablet Settings icon: top right of Home, Connect, Study, and Notebook, scrolling with the page. */
export function PhoneSettingsCorner() {
  const pathname = usePathname();
  if (pathname === null || !CORNER_PAGES.has(pathname)) return null;
  return (
    <div data-settings-corner className="absolute top-2 right-2 z-20 sm:top-3 sm:right-3 lg:hidden">
      <SettingsCornerLink pathname={pathname} />
    </div>
  );
}

// --- Tab bar (phones and tablets) ---------------------------------------------------

/** The bottom tab bar: Home, Connect, Study, and Notebook. */
export function BottomNav() {
  return <BottomNavList pathname={usePathname()} />;
}

/** Each place's divider colour (globals.css --tab-*): the tab's paper, never a state or an action. */
const TAB_PAPER: Record<string, string> = {
  "/": "bg-[var(--tab-home)]",
  "/connect": "bg-[var(--tab-connect)]",
  "/study": "bg-[var(--tab-study)]",
  "/notebook": "bg-[var(--tab-notebook)]",
};

/**
 * The tab bar without an active item; also the Suspense fallback. The four places are the notebook's divider
 * tabs (2026-12-07): coloured paper tabs along the bottom edge, each with its name written on it. The current one
 * stands taller and its name is heavier, so "current" never rests on colour alone.
 */
export function BottomNavList({ pathname }: { pathname: string | null }) {
  const active = pathname === null ? undefined : activeNavHref(TAB_ITEMS, pathname);
  return (
    <ul className="mx-auto grid max-w-xl grid-cols-4 items-end gap-1 px-1">
      {TAB_ITEMS.map((item) => {
        const current = item.href === active;
        return (
          <li key={item.href} className="min-w-0">
            <Link href={item.href} aria-current={current ? "page" : undefined} className={tabClasses(current, item.href)}>
              <span className="max-w-full truncate">{item.shortLabel ?? item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const tabClasses = (active: boolean, href: string) =>
  cn(
    "font-hand flex items-center justify-center rounded-t-md border border-b-0 px-0.5 text-base tracking-[-0.01em] text-fg transition-[min-height] duration-150",
    TAB_PAPER[href],
    active ? "min-h-14 border-line-strong font-semibold" : "min-h-12 border-transparent font-normal text-fg/80 hover:min-h-13",
  );
