import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";

// Renders lyrics Markdown (see the vault note "Spivanky — Lyrics Format"):
// one line = one line, blank line = new stanza, blockquote = chorus.
// react-markdown never renders raw HTML, so a bad paste cannot inject markup.
// No "use client": works in Server Components and in the admin live preview.

const components: Components = {
  p: ({ children }) => <p className="mb-[1.25em] last:mb-0">{children}</p>,
  blockquote: ({ children }) => (
    <blockquote className="mb-[1.25em] border-l-4 border-amber-500 pl-4 font-medium last:mb-0 [&_p]:mb-0">
      {children}
    </blockquote>
  ),
  strong: ({ children }) => (
    <strong className="text-[0.8em] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
      {children}
    </strong>
  ),
  // Lyrics never need these; render their text plainly if they sneak in.
  h1: ({ children }) => <p className="mb-[1.25em] font-semibold">{children}</p>,
  h2: ({ children }) => <p className="mb-[1.25em] font-semibold">{children}</p>,
  h3: ({ children }) => <p className="mb-[1.25em] font-semibold">{children}</p>,
  a: ({ children }) => <>{children}</>,
  img: () => null,
};

export function Lyrics({ markdown, className = "" }: { markdown: string; className?: string }) {
  return (
    <div className={`leading-relaxed ${className}`}>
      <Markdown remarkPlugins={[remarkBreaks]} components={components}>
        {markdown}
      </Markdown>
    </div>
  );
}
