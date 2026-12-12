"use client";

// Runs a small script during HTML parsing, before first paint (Next.js
// "preventing flash before hydration" guide). On the client the tag becomes
// text/plain so React does not warn about rendering a <script>.
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
