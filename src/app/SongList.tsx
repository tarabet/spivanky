"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import type { SongListItem } from "@/lib/songs";
import { LANGUAGE_LABELS, SONG_LANGUAGES, type SongLanguage } from "@/lib/language";
import { FROM_LIST_KEY } from "@/lib/navigation";

// Lowercase, strip accents/diacritics, treat ё/є/ї/і/ґ loosely, so a quick
// search works without the exact letters.
function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ё/g, "е")
    .replace(/[ʼ'’`]/g, "");
}

export function SongList({ songs, initialLanguage }: { songs: SongListItem[]; initialLanguage: SongLanguage | null }) {
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState<SongLanguage | null>(initialLanguage);
  const deferred = useDeferredValue(query);

  // Keep the filter in the URL (?lang=…) so Back from a song returns to the same list.
  function chooseLanguage(next: SongLanguage | null) {
    setLanguage(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("lang", next);
    else url.searchParams.delete("lang");
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    try {
      sessionStorage.setItem(FROM_LIST_KEY, "1");
    } catch {}
  }, []);

  const countBy = new Map<SongLanguage, number>();
  for (const s of songs) if (s.language) countBy.set(s.language, (countBy.get(s.language) ?? 0) + 1);
  // Only languages that have songs; the active one stays even if it has none (e.g. old link).
  const choices = SONG_LANGUAGES.filter((l) => (countBy.get(l) ?? 0) > 0 || l === language);

  const inLanguage = language ? songs.filter((s) => s.language === language) : songs;
  const q = fold(deferred.trim());
  const visible = q ? inLanguage.filter((s) => fold(`${s.artist} ${s.title}`).includes(q)) : inLanguage;

  if (songs.length === 0) {
    return <p className="px-4 py-8 text-center text-zinc-500">No songs yet.</p>;
  }

  return (
    <>
      <div className="sticky top-0 z-10 bg-background/95 px-4 py-3 backdrop-blur">
        <input
          // Browser extensions (password managers, form fillers) add attributes such as
          // __gcruniqueid before React hydrates; ignore those instead of erroring.
          suppressHydrationWarning
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${inLanguage.length} songs`}
          aria-label="Search songs"
          autoComplete="off"
          enterKeyHint="search"
          className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
        {choices.length > 0 && (
          <div role="group" aria-label="Filter by language" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
            <LanguageChip active={!language} label="All" n={songs.length} onClick={() => chooseLanguage(null)} />
            {choices.map((l) => (
              <LanguageChip
                key={l}
                active={language === l}
                label={LANGUAGE_LABELS[l]}
                n={countBy.get(l) ?? 0}
                onClick={() => chooseLanguage(l)}
              />
            ))}
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="px-4 py-8 text-center text-zinc-500">
          {q ? <>Nothing matches “{query.trim()}”.</> : "No songs in this language yet."}
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {visible.map((song) => (
            <li key={song.id}>
              <Link
                href={`/songs/${song.id}`}
                className="block min-h-14 px-4 py-3 active:bg-zinc-100 dark:active:bg-zinc-900"
              >
                <span className="block text-lg font-semibold leading-snug">
                  {song.title}
                  {!song.hasLyrics && <NoLyricsBadge />}
                </span>
                <span className="block text-base text-zinc-600 dark:text-zinc-400">{song.artist}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NoLyricsBadge() {
  return (
    <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-zinc-200 px-2 py-0.5 align-middle text-xs font-medium text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
      no lyrics
    </span>
  );
}

function LanguageChip({ active, label, n, onClick }: { active: boolean; label: string; n: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-10 shrink-0 rounded-full border px-4 text-base ${
        active
          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
          : "border-zinc-300 active:bg-zinc-100 dark:border-zinc-700 dark:active:bg-zinc-900"
      }`}
    >
      {label} <span className="opacity-60">{n}</span>
    </button>
  );
}
