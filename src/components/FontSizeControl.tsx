"use client";

import {
  LYRICS_SIZE_DEFAULT,
  LYRICS_SIZE_KEY,
  LYRICS_SIZE_MAX,
  LYRICS_SIZE_MIN,
  LYRICS_SIZE_STEP,
} from "@/lib/lyricsSize";

// A− / A+ for the lyrics text. The size lives in the --lyrics-size CSS variable
// on <html> (set before paint by the root layout's inline script) and in localStorage.
function currentSize(): number {
  const v = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--lyrics-size"), 10);
  return Number.isFinite(v) ? v : LYRICS_SIZE_DEFAULT;
}

function change(delta: number) {
  const next = Math.min(LYRICS_SIZE_MAX, Math.max(LYRICS_SIZE_MIN, currentSize() + delta));
  document.documentElement.style.setProperty("--lyrics-size", `${next}px`);
  try {
    localStorage.setItem(LYRICS_SIZE_KEY, String(next));
  } catch {
    // private mode / storage full: size still applies for this visit
  }
}

const buttonClass =
  "flex h-11 w-12 items-center justify-center rounded-lg border border-zinc-300 font-semibold active:bg-zinc-200 dark:border-zinc-700 dark:active:bg-zinc-800";

export function FontSizeControl() {
  return (
    <div className="flex gap-2" role="group" aria-label="Text size">
      <button type="button" className={`${buttonClass} text-sm`} onClick={() => change(-LYRICS_SIZE_STEP)} aria-label="Smaller text">
        A−
      </button>
      <button type="button" className={`${buttonClass} text-lg`} onClick={() => change(LYRICS_SIZE_STEP)} aria-label="Larger text">
        A+
      </button>
    </div>
  );
}
