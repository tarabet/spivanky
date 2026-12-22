"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import type { SessionFormState } from "./actions";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-3 text-base dark:border-zinc-700 dark:bg-zinc-900";
const labelClass = "mb-1 block text-sm text-zinc-600 dark:text-zinc-400";

/** Create (empty `initial`, resets after saving) or edit a session: date, title, notes. */
export function SessionForm({
  initial,
  save,
  submitLabel,
  resetOnSuccess = false,
}: {
  initial: { date: string; title: string; notes: string };
  save: (prev: SessionFormState, formData: FormData) => Promise<SessionFormState>;
  submitLabel: string;
  resetOnSuccess?: boolean;
}) {
  const [state, action, pending] = useActionState<SessionFormState, FormData>(save, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
        <label className="block">
          <span className={labelClass}>Date</span>
          <input
            suppressHydrationWarning
            type="date"
            name="date"
            required
            defaultValue={initial.date}
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Title (optional)</span>
          <input
            suppressHydrationWarning
            name="title"
            maxLength={100}
            autoComplete="off"
            placeholder="e.g. Christmas"
            defaultValue={initial.title}
            className={inputClass}
          />
        </label>
      </div>
      <label className="block">
        <span className={labelClass}>Notes (optional)</span>
        <textarea
          suppressHydrationWarning
          name="notes"
          maxLength={1000}
          rows={2}
          placeholder="Place, time…"
          defaultValue={initial.notes}
          className={inputClass}
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50 sm:w-auto dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Saving…" : submitLabel}
      </button>
      {state && (
        <p
          role="status"
          className={`text-sm ${state.ok ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}`}
        >
          {state.message}
          {state.link && (
            <>
              {" "}
              <Link href={state.link.href} className="font-medium underline">
                {state.link.label}
              </Link>
            </>
          )}
        </p>
      )}
    </form>
  );
}
