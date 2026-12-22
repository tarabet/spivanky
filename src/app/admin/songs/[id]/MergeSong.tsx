"use client";

import { type FormEvent, useActionState, useState } from "react";
import type { FormState } from "../../actions";

/** mergeSongs bound to this song on the server (same pattern as the other admin forms). */
type MergeAction = (prev: FormState, formData: FormData) => Promise<FormState>;

export type SongOption = { id: number; label: string };

function votesText(n: number): string {
  return `${n} ${n === 1 ? "vote" : "votes"}`;
}

function confirmMerge(label: string, votes: number) {
  return (e: FormEvent<HTMLFormElement>) => {
    const what = votes > 0 ? `Move ${votesText(votes)} to “${label}” and delete this song?` : `Merge into “${label}” and delete this song?`;
    if (!window.confirm(what)) e.preventDefault();
  };
}

function Message({ state }: { state: FormState }) {
  if (!state || state.ok) return null;
  return (
    <p role="status" className="text-sm text-red-700 dark:text-red-400">
      {state.message}
    </p>
  );
}

/** One button: merge this song into a known song (offered when a name fix clashes). */
export function MergeIntoButton({ merge, into, votes }: { merge: MergeAction; into: SongOption; votes: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(merge, null);
  return (
    <form action={action} onSubmit={confirmMerge(into.label, votes)} className="space-y-2">
      <input type="hidden" name="into" value={into.id} />
      <button
        disabled={pending}
        className="rounded-lg border border-zinc-900 px-4 py-2.5 text-sm font-medium disabled:opacity-50 dark:border-zinc-100"
      >
        {pending ? "Merging…" : `Merge into it${votes > 0 ? ` (moves ${votesText(votes)})` : ""}`}
      </button>
      <Message state={state} />
    </form>
  );
}

/** Pick any other song ("Artist — Title") and merge this one into it. */
export function MergeSongForm({ merge, songs, votes }: { merge: MergeAction; songs: SongOption[]; votes: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(merge, null);
  const [text, setText] = useState("");
  const picked = songs.find((s) => s.label === text.trim());

  return (
    <form
      action={action}
      onSubmit={(e) => (picked ? confirmMerge(picked.label, votes)(e) : e.preventDefault())}
      className="space-y-3"
    >
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        For a duplicate of another song. This song’s votes move there
        {votes > 0 ? ` (${votesText(votes)})` : ""}, and its lyrics too if that song has none. Then this song is deleted.
      </p>
      <label className="block">
        <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">The right song</span>
        <input
          suppressHydrationWarning
          list="merge-song-options"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Start typing the artist or title…"
          autoComplete="off"
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-3 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
        <datalist id="merge-song-options">
          {songs.map((s) => (
            <option key={s.id} value={s.label} />
          ))}
        </datalist>
      </label>
      <input type="hidden" name="into" value={picked?.id ?? ""} />
      <button
        disabled={pending || !picked}
        className="w-full rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50 sm:w-auto dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Merging…" : "Merge"}
      </button>
      <Message state={state} />
    </form>
  );
}
