import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Literata, Shantell_Sans } from "next/font/google";
import { AppShell } from "@/components/layout/app-shell";
import { ThemeColorSync } from "@/components/layout/theme-color";
import { ServiceWorkerRegistration } from "@/components/pwa/service-worker-registration";
import { SyncBoot } from "@/components/pwa/sync-boot";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

// Fonts are downloaded at build time and served from this site (no requests to other sites).
/*
 * The notebook's three hands (2026-12-07, "the study notebook"):
 *   Atkinson Hyperlegible Next  the printed labels and everything you operate (made for low-vision readers; clear
 *                               for young and ESL readers)
 *   Literata                    the printed scriptures: scripture, questions, study titles
 *   Shantell Sans               the learner's own hand: page names written on the divider, margin notes, Your note
 * All three are OFL, downloaded at build time and served from this site.
 */
const atkinson = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-atkinson", display: "swap" });
/** Shantell Sans with its "informal" axis, so it reads as handwriting rather than a typeface. */
const shantell = Shantell_Sans({ subsets: ["latin"], axes: ["INFM"], variable: "--font-shantell", display: "swap" });
/** Literata was designed for long-form reading on screens: scripture, titles, and reflections. */
const literata = Literata({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-literata",
  display: "swap",
});

/** What a shared link shows (Open Graph, and Twitter/X, which copies it). */
const PREVIEW_DESCRIPTION = "Study the scriptures and come to know Jesus Christ, one real gospel question at a time.";

export const metadata: Metadata = {
  // Absolute URLs for the preview image and other metadata links.
  metadataBase: new URL("https://gospellabs.softlockedlive.com"),
  title: {
    default: "Gospel Labs",
    template: "%s · Gospel Labs",
  },
  description:
    "Study the scriptures and come to know Jesus Christ. Guided studies, puzzles, a Scripture Explorer, and a private notebook of your discoveries—all on your own device.",
  applicationName: "Gospel Labs",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Gospel Labs", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // The image is src/app/opengraph-image.png (its alt text is beside it), so Next.js adds og:image and twitter:image.
  openGraph: {
    type: "website",
    siteName: "Gospel Labs",
    title: "Gospel Labs",
    description: PREVIEW_DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Kept in step with the chosen theme by <ThemeColorSync />.
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${atkinson.variable} ${literata.variable} ${shantell.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
        <ThemeColorSync />
        <ServiceWorkerRegistration />
        <SyncBoot />
      </body>
    </html>
  );
}
