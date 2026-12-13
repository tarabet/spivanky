"use client";

import { useRef } from "react";
import { LANGUAGE_LABELS, SONG_LANGUAGES, type SongLanguage } from "@/lib/language";

/** Saves as soon as another language is picked; no separate button needed. */
export function LanguageSelect({
  value,
  save,
}: {
  value: SongLanguage | null;
  save: (formData: FormData) => Promise<void>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={save} className="flex items-center gap-2 text-sm">
      <label htmlFor="song-language" className="text-zinc-600 dark:text-zinc-400">
        Language
      </label>
      <select
        id="song-language"
        name="language"
        defaultValue={value ?? ""}
        onChange={() => formRef.current?.requestSubmit()}
        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
      >
        <option value="">Not set (detect from lyrics)</option>
        {SONG_LANGUAGES.map((l) => (
          <option key={l} value={l}>
            {LANGUAGE_LABELS[l]}
          </option>
        ))}
      </select>
    </form>
  );
}
