import type { Metadata, Viewport } from "next";
import { InlineScript } from "@/components/InlineScript";
import { applySavedLyricsSizeScript } from "@/lib/lyricsSize";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Spivanky", template: "%s · Spivanky" },
  description: "Lyrics for our singing evenings",
  // Private link for a small group: keep it out of search engines.
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The inline script sets --lyrics-size on <html> before React hydrates.
    <html lang="uk" className="h-full antialiased" suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <InlineScript html={applySavedLyricsSizeScript} />
        {children}
      </body>
    </html>
  );
}
