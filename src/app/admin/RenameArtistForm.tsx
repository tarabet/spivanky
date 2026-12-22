"use client";

import { type FormEvent, useActionState, useState } from "react";
import { type ArtistOption, artistRelation } from "@/lib/artists";
import { type FormState, renameArtist } from "./actions";
import { ArtistInput } from "./ArtistInput";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-3 text-base dark:border-zinc-700 dark:bg-zinc-900";

/**
 * Rename an artist on all their songs, or merge two spellings into one.
 * "Likely duplicates" fill the form in one tap; the rename itself still needs a confirm.
 */
export function RenameArtistForm({
  artists,
  duplicates,
}: {
  artists: ArtistOption[];
  duplicates: [ArtistOption, ArtistOption][];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(renameArtist, null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // After a rename the old name is gone from the list: clear both fields.
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (state?.ok) {
      setFrom("");
      setTo("");
    }
  }

  const fromSongs = artists.find((a) => a.name === from)?.songs ?? 0;
  const target = artists.find((a) => a.name !== from && artistRelation(a.name, to) === "exact");

  function confirmRename(e: FormEvent<HTMLFormElement>) {
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const what = submitter?.name === "mergeDuplicates"
      ? `Rename “${from}” to “${target?.name ?? to.trim()}” and merge ${state?.mergeDuplicates} duplicate song(s) into the existing ones? Votes and lyrics are kept.`
      : target
      ? `Merge ${fromSongs} song(s) of “${from}” into “${target.name}”?`
      : `Rename “${from}” to “${to.trim()}” on ${fromSongs} song(s)?`;
    if (!window.confirm(what)) e.preventDefault();
  }

  return (
    <div className="space-y-4">
      {duplicates.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Probably the same artist — tap to fill in the form:</p>
          <ul className="flex flex-wrap gap-2">
            {duplicates.map(([a, b]) => (
              <li key={`${a.name}\u0000${b.name}`}>
                <button
                  type="button"
                  onClick={() => {
                    setFrom(a.name);
                    setTo(b.name);
                  }}
                  className="rounded-full border border-amber-500 px-3 py-1.5 text-sm"
                >
                  {a.name} <span className="opacity-60">({a.songs})</span> → {b.name}{" "}
                  <span className="opacity-60">({b.songs})</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form action={action} onSubmit={confirmRename} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">Artist to rename</span>
            <select name="from" required value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass}>
              <option value="" disabled>
                Choose…
              </option>
              {artists.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name} ({a.songs})
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">New name</span>
            <ArtistInput
              name="to"
              artists={artists.filter((a) => a.name !== from)}
              value={to}
              onChange={setTo}
              className={inputClass}
            />
            {target && <span className="mt-1 block text-xs text-zinc-500">Will merge into “{target.name}”</span>}
          </label>
        </div>
        <button
          type="submit"
          disabled={pending || !from || !to.trim()}
          className="w-full rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50 sm:w-auto dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "Renaming…" : target ? "Merge" : "Rename"}
        </button>
        {state?.mergeDuplicates && !pending && (
          <button
            type="submit"
            name="mergeDuplicates"
            value="yes"
            className="ml-0 w-full rounded-lg border border-zinc-900 px-4 py-3 font-medium sm:ml-3 sm:w-auto dark:border-zinc-100"
          >
            Rename and merge {state.mergeDuplicates} {state.mergeDuplicates === 1 ? "duplicate" : "duplicates"}
          </button>
        )}
        {state && (
          <p
            role="status"
            className={`text-sm ${state.ok ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}`}
          >
            {state.message}
          </p>
        )}
      </form>
    </div>
  );
}
