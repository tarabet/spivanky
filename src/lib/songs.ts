import { and, count, eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { PUBLIC_STATUSES, type SongLanguage, songs } from "@/db/schema";
import type { ArtistOption } from "@/lib/artists";

const collator = new Intl.Collator(["uk", "en"], { sensitivity: "base", numeric: true });

export type SongListItem = { id: number; artist: string; title: string; language: SongLanguage | null };

/** Songs with lyrics, sorted artist → title (Ukrainian-aware collation). */
export async function getPublicSongs(): Promise<SongListItem[]> {
  const rows = await db
    .select({ id: songs.id, artist: songs.artist, title: songs.title, language: songs.language })
    .from(songs)
    .where(inArray(songs.lyricsStatus, [...PUBLIC_STATUSES]));
  return rows.sort((a, b) => collator.compare(a.artist, b.artist) || collator.compare(a.title, b.title));
}

/** One public song with lyrics, or null. Cached per request (page + metadata share it). */
export const getPublicSong = cache(async (id: number) => {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [song] = await db
    .select({ id: songs.id, artist: songs.artist, title: songs.title, lyricsMd: songs.lyricsMd })
    .from(songs)
    .where(and(eq(songs.id, id), inArray(songs.lyricsStatus, [...PUBLIC_STATUSES])));
  return song?.lyricsMd ? { ...song, lyricsMd: song.lyricsMd } : null;
});

/** Every artist with their song count (all statuses), sorted by name. For the admin forms. */
export const getArtistOptions = cache(async (): Promise<ArtistOption[]> => {
  const rows = await db.select({ name: songs.artist, songs: count() }).from(songs).groupBy(songs.artist);
  return rows.sort((a, b) => collator.compare(a.name, b.name));
});
