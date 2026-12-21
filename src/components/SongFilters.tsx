"use client";

// Search box + language chips shared by the song list (/) and the voting page
// (/sessions/[id]), so both find songs the same way.

import { type ReactNode, useDeferredValue, useState } from "react";
import { LANGUAGE_LABELS, SONG_LANGUAGES, type SongLanguage } from "@/lib/language";
import type { SongListItem } from "@/lib/songs";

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

export function useSongFilter<T extends SongListItem>(songs: T[], initialLanguage: SongLanguage | null) {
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

  const countBy = new Map<SongLanguage, number>();
  for (const s of songs) if (s.language) countBy.set(s.language, (countBy.get(s.language) ?? 0) + 1);
  // Only languages that have songs; the active one stays even if it has none (e.g. old link).
  const choices = SONG_LANGUAGES.filter((l) => (countBy.get(l) ?? 0) > 0 || l === language);

  const inLanguage = language ? songs.filter((s) => s.language === language) : songs;
  const q = fold(deferred.trim());
  const visible = q ? inLanguage.filter((s) => fold(`${s.artist} ${s.title}`).includes(q)) : inLanguage;

  return { total: songs.length, query, setQuery, hasQuery: q !== "", language, chooseLanguage, choices, countBy, inLanguage, visible };
}

export type SongFilter = ReturnType<typeof useSongFilter>;

/**
 * Sticky search box and chips. `top` goes above the search box (e.g. "Save my votes");
 * `extraChips` go before the language chips (e.g. "My votes").
 */
export function SongFilters({ filter, top, extraChips }: { filter: SongFilter; top?: ReactNode; extraChips?: ReactNode }) {
  const { total, query, setQuery, language, chooseLanguage, choices, countBy, inLanguage } = filter;
  return (
    <div className="sticky top-0 z-10 bg-background/95 px-4 py-3 backdrop-blur">
      {top}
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
      {(choices.length > 0 || extraChips) && (
        <div role="group" aria-label="Filter songs" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {extraChips}
          {choices.length > 0 && (
            <>
              <FilterChip active={!language} label="All" n={total} onClick={() => chooseLanguage(null)} />
              {choices.map((l) => (
                <FilterChip
                  key={l}
                  active={language === l}
                  label={LANGUAGE_LABELS[l]}
                  n={countBy.get(l) ?? 0}
                  onClick={() => chooseLanguage(l)}
                />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** "No songs match" / "none in this language" text for an empty filtered list. */
export function EmptyFilterMessage({ filter, children }: { filter: SongFilter; children?: ReactNode }) {
  return (
    <p className="px-4 py-8 text-center text-zinc-500">
      {children ?? (filter.hasQuery ? <>Nothing matches “{filter.query.trim()}”.</> : "No songs in this language yet.")}
    </p>
  );
}

export function FilterChip({
  active,
  label,
  n,
  onClick,
}: {
  active: boolean;
  label: string;
  n: number;
  onClick: () => void;
}) {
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

/** Grey "no lyrics" badge: the song is in the list but its lyrics are not added yet. */
export function NoLyricsBadge() {
  return (
    <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-zinc-200 px-2 py-0.5 align-middle text-xs font-medium text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
      no lyrics
    </span>
  );
}
