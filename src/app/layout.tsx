import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Nav } from "@/components/Nav";
import { APP_NAME, UNIVERSITY } from "@/lib/constants";
import "./globals.css";

// Every page shows live availability and needs a fresh CSP nonce, so nothing is pre-built.
export const dynamic = "force-dynamic";

const body = localFont({
  src: [
    { path: "../fonts/atkinson-hyperlegible-latin-400-normal.woff2", weight: "400" },
    { path: "../fonts/atkinson-hyperlegible-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-body",
  display: "swap",
});
const placard = localFont({
  src: [
    { path: "../fonts/barlow-condensed-latin-500-normal.woff2", weight: "500" },
    { path: "../fonts/barlow-condensed-latin-600-normal.woff2", weight: "600" },
    { path: "../fonts/barlow-condensed-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-placard",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${APP_NAME} — ${UNIVERSITY}`, template: `%s | ${APP_NAME}` },
  description: "Find a free classroom, lab or seminar room at Presidency University and request it in seconds.",
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#13336b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${placard.variable}`}>
      <body className="min-h-dvh flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 btn btn-primary">
          Skip to content
        </a>
        <Nav />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="no-print border-t border-line mt-16">
          <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted flex flex-wrap gap-x-6 gap-y-2 justify-between">
            <span>{APP_NAME} for {UNIVERSITY}. Built for WebFusion 2026.</span>
            <span className="flex gap-4">
              <a className="underline underline-offset-2" href="/board">Today&apos;s room board</a>
              <a className="underline underline-offset-2" href="/security">How we protect your data</a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
