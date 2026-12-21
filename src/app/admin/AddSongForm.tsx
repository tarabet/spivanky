"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import type { ArtistOption } from "@/lib/artists";
import { LANGUAGE_LABELS, SONG_LANGUAGES } from "@/lib/language";
import { addSong, type FormState } from "./actions";
import { ArtistInput } from "./ArtistInput";
import { SimilarArtistPrompt } from "./SimilarArtistPrompt";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-3 text-base dark:border-zinc-700 dark:bg-zinc-900";

export function AddSongForm({ artists }: { artists: ArtistOption[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addSong, null);
  const [artist, setArtist] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const artistRef = useRef<HTMLInputElement>(null);

  // Controlled field: form.reset() does not clear it. Reset when a new result arrives.
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (state?.ok) setArtist("");
  }

  // After a successful add, clear the form and go back to the first field.
  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      artistRef.current?.focus();
    }
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="block">
          <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">Artist</span>
          <ArtistInput artists={artists} value={artist} onChange={setArtist} inputRef={artistRef} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">Title</span>
          <input suppressHydrationWarning name="title" required maxLength={200} autoComplete="off" className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-zinc-600 dark:text-zinc-400">Language</span>
          <select name="language" defaultValue="" className={inputClass}>
            <option value="">Detect from lyrics</option>
            {SONG_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {LANGUAGE_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50 sm:w-auto dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Adding…" : "Add song"}
      </button>
      {state?.similarArtist && !pending && (
        <SimilarArtistPrompt message={state.message} similar={state.similarArtist} typed={artist.trim()} />
      )}
      {state && !state.similarArtist && (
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
