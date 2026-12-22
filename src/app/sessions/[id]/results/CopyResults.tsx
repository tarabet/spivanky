"use client";

import { useEffect, useRef, useState } from "react";

/** Copies the results as plain text (for the group chat or notes). */
export function CopyResults({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed"); // e.g. clipboard blocked on plain http from a phone
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="min-h-11 rounded-xl border border-zinc-300 px-4 text-base font-medium active:bg-zinc-100 dark:border-zinc-700 dark:active:bg-zinc-900"
    >
      {state === "copied" ? "Copied ✓" : state === "failed" ? "Could not copy" : "Copy list"}
    </button>
  );
}
