"use client";

import Link from "next/link";
import { useEffect } from "react";
import { EmptyFilterMessage, NoLyricsBadge, SongFilters, useSongFilter } from "@/components/SongFilters";
import type { SongLanguage } from "@/lib/language";
import { FROM_LIST_KEY } from "@/lib/navigation";
import type { SongListItem } from "@/lib/songs";

export function SongList({ songs, initialLanguage }: { songs: SongListItem[]; initialLanguage: SongLanguage | null }) {
  const filter = useSongFilter(songs, initialLanguage);

  useEffect(() => {
    try {
      sessionStorage.setItem(FROM_LIST_KEY, "1");
    } catch {}
  }, []);

  if (songs.length === 0) {
    return <p className="px-4 py-8 text-center text-zinc-500">No songs yet.</p>;
  }

  return (
    <>
      <SongFilters filter={filter} />

      {filter.visible.length === 0 ? (
        <EmptyFilterMessage filter={filter} />
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {filter.visible.map((song) => (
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
