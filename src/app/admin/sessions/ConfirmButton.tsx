"use client";

import type { FormEvent, ReactNode } from "react";

const tones = {
  neutral: "border-zinc-400",
  danger: "border-red-600 text-red-700 dark:text-red-400",
};

/** A one-button form for a bound server action, optionally asking for confirmation first. */
export function ConfirmButton({
  action,
  confirm,
  tone = "neutral",
  small = false,
  children,
}: {
  action: () => Promise<void>;
  confirm?: string;
  tone?: keyof typeof tones;
  small?: boolean;
  children: ReactNode;
}) {
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    if (confirm && !window.confirm(confirm)) e.preventDefault();
  }
  return (
    <form action={action} onSubmit={onSubmit}>
      <button
        className={`rounded-lg border font-medium ${small ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm"} ${tones[tone]}`}
      >
        {children}
      </button>
    </form>
  );
}
