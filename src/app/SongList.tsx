"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import type { SongListItem } from "@/lib/songs";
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

export function SongList({ songs }: { songs: SongListItem[] }) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);

  useEffect(() => {
    try {
      sessionStorage.setItem(FROM_LIST_KEY, "1");
    } catch {}
  }, []);

  const q = fold(deferred.trim());
  const visible = q ? songs.filter((s) => fold(`${s.artist} ${s.title}`).includes(q)) : songs;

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
          placeholder={`Search ${songs.length} songs`}
          aria-label="Search songs"
          autoComplete="off"
          enterKeyHint="search"
          className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
      </div>

      {visible.length === 0 ? (
        <p className="px-4 py-8 text-center text-zinc-500">Nothing matches “{query.trim()}”.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {visible.map((song) => (
            <li key={song.id}>
              <Link
                href={`/songs/${song.id}`}
                className="block min-h-14 px-4 py-3 active:bg-zinc-100 dark:active:bg-zinc-900"
              >
                <span className="block text-lg font-semibold leading-snug">{song.title}</span>
                <span className="block text-base text-zinc-600 dark:text-zinc-400">{song.artist}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
