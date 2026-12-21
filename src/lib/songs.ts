import { count, eq, inArray, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { PUBLIC_STATUSES, type SongLanguage, songs } from "@/db/schema";
import type { ArtistOption } from "@/lib/artists";

const collator = new Intl.Collator(["uk", "en"], { sensitivity: "base", numeric: true });

/** Artist → title order used everywhere (Ukrainian-aware collation). */
export function compareSongs(a: { artist: string; title: string }, b: { artist: string; title: string }): number {
  return collator.compare(a.artist, b.artist) || collator.compare(a.title, b.title);
}

export type SongListItem = {
  id: number;
  artist: string;
  title: string;
  language: SongLanguage | null;
  /** False while the song waits for lyrics (pending / not_found / error): listed, marked "no lyrics". */
  hasLyrics: boolean;
};

// Lyrics are shown only for public statuses; a not_found/error row may hold leftover text.
export const hasLyricsSql = sql<boolean>`(${inArray(songs.lyricsStatus, [...PUBLIC_STATUSES])} and coalesce(${songs.lyricsMd}, '') <> '')`;

/** Every song, with or without lyrics, sorted artist → title (Ukrainian-aware collation). */
export async function getPublicSongs(): Promise<SongListItem[]> {
  const rows = await db
    .select({
      id: songs.id,
      artist: songs.artist,
      title: songs.title,
      language: songs.language,
      hasLyrics: hasLyricsSql.mapWith(Boolean),
    })
    .from(songs);
  return rows.sort(compareSongs);
}

/**
 * One song, or null if the id does not exist. lyricsMd is null while the song has no
 * public lyrics yet. Cached per request (page + metadata share it).
 */
export const getPublicSong = cache(async (id: number) => {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [song] = await db
    .select({
      id: songs.id,
      artist: songs.artist,
      title: songs.title,
      lyricsMd: sql<string | null>`case when ${hasLyricsSql} then ${songs.lyricsMd} end`,
    })
    .from(songs)
    .where(eq(songs.id, id));
  return song ?? null;
});

/** Every artist with their song count (all statuses), sorted by name. For the admin forms. */
export const getArtistOptions = cache(async (): Promise<ArtistOption[]> => {
  const rows = await db.select({ name: songs.artist, songs: count() }).from(songs).groupBy(songs.artist);
  return rows.sort((a, b) => collator.compare(a.name, b.name));
});
