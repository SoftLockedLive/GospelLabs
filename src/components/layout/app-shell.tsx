import { Suspense, type ReactNode } from "react";
import { OfflineNotice } from "@/components/pwa/offline-notice";
import { UpdateNotice } from "@/components/pwa/update-notice";
import { WhatsNew } from "@/components/release/whats-new";
import { cn } from "@/lib/cn";
import { Brand } from "./brand";
import { BottomNav, BottomNavList, PhoneSettingsCorner, SidebarNav, SidebarNavList, SidebarSettings, SettingsCornerLink } from "./nav-links";

/**
 * Responsive application frame (4.0): Home, Connect, Study, and Notebook, as a
 * bottom tab bar on phones and tablets and at the top of the sidebar on large
 * screens, with the study modes below them. Settings is an icon in the corner:
 * beside the wordmark in the sidebar, and at the top right of the four main
 * pages on phones. Phones have no top bar (3.0): each page starts with its own
 * title. A study step hides the tab bar too (useFocusMode), and shows its own
 * slim bar.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-accent-fg"
      >
        Skip to content
      </a>

      {/* The sidebar is a column of the page, so its edge and background run the page's full height; its contents
          stay in view (sticky, one screen tall), with the privacy line at the bottom of the screen. */}
      <aside className="z-30 hidden w-64 shrink-0 border-r-[1.5px] border-margin bg-canvas lg:block">
        <div className="sticky top-0 flex h-dvh flex-col">
          <div className="flex items-center justify-between gap-2 pt-6 pr-3 pb-6 pl-6">
            <Brand showTagline={false} />
            <Suspense fallback={<SettingsCornerLink pathname={null} />}>
              <SidebarSettings />
            </Suspense>
          </div>
          <nav aria-label="Primary" className="scrollbar-none flex-1 overflow-y-auto px-3 pb-3">
            {/* usePathname suspends on routes whose params are only known at request time. */}
            <Suspense fallback={<SidebarNavList pathname={null} />}>
              <SidebarNav />
            </Suspense>
          </nav>
          <p className="px-6 pt-1 pb-5 text-[13px] leading-snug text-subtle">No tracking. Your study stays on this device unless you sign in to sync.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">

        <UpdateNotice />
        <OfflineNotice />
        <WhatsNew />
        {/* overflow-x-clip: anything too wide is cut off here instead of widening the page, which on phones also
            pushes the fixed tab bar off screen. e2e/study-responsive.spec.ts still finds such elements. */}
        <main id="main" className="page-margin relative isolate flex-1 overflow-x-clip pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0">
          <Suspense fallback={null}>
            <PhoneSettingsCorner />
          </Suspense>
          {children}
        </main>
      </div>

      <nav
        aria-label="Primary"
        data-tabbar
        className="glass-bar fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-xl rounded-full p-1 lg:hidden"
      >
        <Suspense fallback={<BottomNavList pathname={null} />}>
          <BottomNav />
        </Suspense>
      </nav>
    </div>
  );
}

/**
 * The one content frame (4.9): every page sits in the same centred frame to the right of the sidebar (72rem with
 * its padding), so pages share their centre and their wide edges. `narrow` pages (reading, games, forms, short
 * lists) are a 48rem column centred in that frame. `className` styles the column itself, so a page can still make
 * it a flex column or cap it (an old `max-w-3xl` caps and centres it like `narrow`).
 */
export function PageContainer({ children, className = "", narrow = false }: { children: ReactNode; className?: string; narrow?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-6xl pt-6 pr-5 pb-8 pl-7 sm:py-10 sm:pr-6 sm:pl-10 lg:px-10 lg:py-12">
      <div className={cn("mx-auto w-full min-w-0", narrow && "max-w-3xl", className)}>{children}</div>
    </div>
  );
}

/** The narrow column for reading and game pages (a passage, today's puzzle, a case file), in the shared frame. */
export function ReadingContainer({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <PageContainer narrow className={className}>
      {children}
    </PageContainer>
  );
}
