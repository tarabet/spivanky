"use client";

import { useActionState, useState } from "react";
import type { ArtistOption } from "@/lib/artists";
import type { FormState } from "../../actions";
import { ArtistInput } from "../../ArtistInput";
import { SimilarArtistPrompt } from "../../SimilarArtistPrompt";
import { MergeIntoButton } from "./MergeSong";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-3 text-base dark:border-zinc-700 dark:bg-zinc-900";

/** Fix a song's artist and title (typos, wrong spelling). Same artist suggestions as "Add a song". */
export function SongDetailsForm({
  merge,
  votes,
  artist: initialArtist,
  title: initialTitle,
  artists,
  retryNote,
  save,
}: {
  merge: (prev: FormState, formData: FormData) => Promise<FormState>;
  votes: number;
  artist: string;
  title: string;
  artists: ArtistOption[];
  retryNote: boolean;
  save: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    save,
    null,
  );
  const [artist, setArtist] = useState(initialArtist);
  const [title, setTitle] = useState(initialTitle);

  // The server may save a different spelling (an existing artist's): show what was saved.
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (state?.saved) {
      setArtist(state.saved.artist);
      setTitle(state.saved.title);
    }
  }

  const changed =
    artist.trim() !== initialArtist || title.trim() !== initialTitle;

  return (
    <div className="space-y-3">
      <form action={action} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">
              Artist
            </span>
            <ArtistInput
              artists={artists}
              value={artist}
              onChange={setArtist}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">
              Title
            </span>
            <input
              suppressHydrationWarning
              name="title"
              required
              maxLength={200}
              autoComplete="off"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
        {retryNote && changed && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Saving puts the song back to “pending”, so the lyrics script
            searches again under the new name.
          </p>
        )}
        <button
          type="submit"
          disabled={pending || !changed}
          className="w-full rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50 sm:w-auto dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "Saving…" : "Save name"}
        </button>
        {state?.similarArtist && !pending && (
          <SimilarArtistPrompt
            message={state.message}
            similar={state.similarArtist}
            typed={artist.trim()}
          />
        )}
        {state && !state.similarArtist && (
          <p
            role="status"
            className={`text-sm ${state.ok ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}`}
          >
            {state.message}
          </p>
        )}
      </form>
      {/* The new name belongs to another song: merge into it instead (own form: forms cannot nest). */}
      {state?.mergeInto && !pending && (
        <MergeIntoButton merge={merge} into={state.mergeInto} votes={votes} />
      )}
    </div>
  );
}
