// Merge a duplicate song into the right one without losing votes (e.g. "Metalica — Nothing
// Else Maters" into "Metallica — Nothing Else Matters"). Votes point to song ids, so a
// plain rename keeps them; only a merge has to move them.

import { count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { PUBLIC_STATUSES, type Song, songs, votes } from "@/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type MergeResult = { moved: number; duplicates: number };

export class MergeError extends Error {}

function hasLyrics(song: Song): boolean {
  return (PUBLIC_STATUSES as readonly string[]).includes(song.lyricsStatus) && Boolean(song.lyricsMd?.trim());
}

/**
 * Inside a transaction: move `fromId`'s votes to `intoId` (a device that voted for both in a
 * session keeps one vote), keep its lyrics and language if `intoId` has none, then delete it.
 */
export async function mergeSongIn(tx: Tx, fromId: number, intoId: number): Promise<MergeResult> {
  if (fromId === intoId) throw new MergeError("A song cannot be merged into itself.");
  // Lock both rows so a parallel edit cannot change them halfway.
  const [from] = await tx.select().from(songs).where(eq(songs.id, fromId)).for("update");
  const [into] = await tx.select().from(songs).where(eq(songs.id, intoId)).for("update");
  if (!from) throw new MergeError("The song to merge no longer exists.");
  if (!into) throw new MergeError("The song to merge into no longer exists.");

  const [{ total }] = await tx.select({ total: count() }).from(votes).where(eq(votes.songId, fromId));
  const copied = await tx.execute(sql`
    insert into ${votes} (session_id, song_id, client_id, created_at)
    select session_id, ${intoId}, client_id, created_at from ${votes} where song_id = ${fromId}
    on conflict do nothing
    returning id`);
  const moved = copied.length;

  const keep: Partial<Song> = {};
  if (!hasLyrics(into) && hasLyrics(from)) {
    Object.assign(keep, {
      lyricsMd: from.lyricsMd,
      lyricsStatus: from.lyricsStatus,
      lyricsSource: from.lyricsSource,
      lastError: null,
    });
  }
  if (!into.language && from.language) keep.language = from.language;
  if (Object.keys(keep).length > 0) await tx.update(songs).set(keep).where(eq(songs.id, intoId));

  await tx.delete(songs).where(eq(songs.id, fromId)); // its leftover (duplicate) votes go with it
  return { moved, duplicates: total - moved };
}

/** Merge one song into another, in its own transaction. */
export function mergeSong(fromId: number, intoId: number): Promise<MergeResult> {
  return db.transaction((tx) => mergeSongIn(tx, fromId, intoId));
}

/** Votes for a song across all sessions (for warnings before delete/merge). */
export async function countSongVotes(songId: number): Promise<number> {
  const [{ n }] = await db.select({ n: count() }).from(votes).where(eq(votes.songId, songId));
  return n;
}

/** "4 votes moved, 1 was a duplicate." */
export function describeMerge({ moved, duplicates }: MergeResult): string {
  const v = (n: number) => `${n} ${n === 1 ? "vote" : "votes"}`;
  if (moved === 0 && duplicates === 0) return "It had no votes.";
  return `${v(moved)} moved${duplicates > 0 ? `, ${duplicates} ${duplicates === 1 ? "was a duplicate" : "were duplicates"}` : ""}.`;
}
