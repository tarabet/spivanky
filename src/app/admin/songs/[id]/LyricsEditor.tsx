"use client";

import { useActionState, useState } from "react";
import { Lyrics } from "@/components/Lyrics";
import type { FormState } from "../../actions";

type SaveAction = (prev: FormState, formData: FormData) => Promise<FormState>;

export function LyricsEditor({ initial, save }: { initial: string; save: SaveAction }) {
  const [text, setText] = useState(initial);
  const [state, action, pending] = useActionState<FormState, FormData>(save, null);
  const dirty = text !== initial;

  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">
            Markdown — blank line = new stanza, <code>&gt; </code> = chorus, <code>**Приспів**</code> = label
          </span>
          <textarea
            suppressHydrationWarning // browser extensions add attributes before hydration
            name="lyrics"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={24}
            spellCheck={false}
            className="w-full rounded-lg border border-zinc-300 bg-white p-3 font-mono text-sm leading-relaxed dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>
        <div>
          <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">Preview</span>
          <div className="min-h-40 rounded-lg border border-zinc-200 p-4 text-xl dark:border-zinc-800">
            {text.trim() ? <Lyrics markdown={text} /> : <p className="text-base text-zinc-500">Nothing to preview.</p>}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || !text.trim()}
          className="rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "Saving…" : "Save lyrics"}
        </button>
        {dirty && !pending && <span className="text-sm text-amber-700 dark:text-amber-400">Unsaved changes</span>}
        {state && (
          <span role="status" className={`text-sm ${state.ok ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}`}>
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}
