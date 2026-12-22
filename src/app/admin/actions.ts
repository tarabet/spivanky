"use server";

// Admin mutations. No accounts (decision 0001-no-auth-private-link); when ADMIN_PASSWORD
// is set, every action checks the Basic Auth password itself (see src/proxy.ts for why).
// Input is always validated.

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { songs } from "@/db/schema";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { matchArtist } from "@/lib/artists";
import { isSongLanguage } from "@/lib/language";
import { getOpenSession } from "@/lib/sessions";
import { describeMerge, MergeError, mergeSong, mergeSongIn } from "@/lib/songMerge";

// similarArtist: the save was held because an existing artist looks like the same one;
// the form offers "use it" / "keep mine" and submits again with artistChoice.
// saved: the names as stored (the server may use an existing artist's spelling).
export type FormState = {
  ok: boolean;
  message: string;
  similarArtist?: string;
  saved?: { artist: string; title: string };
  link?: { href: string; label: string };
  // A fix clashed with an existing song: offer to merge into it (keeps votes and lyrics).
  mergeInto?: { id: number; label: string };
  // An artist rename clashed on this many titles: offer "rename and merge".
  mergeDuplicates?: number;
} | null;

const MAX_NAME = 200;
const MAX_LYRICS = 50_000;

async function requireAdmin(): Promise<void> {
  if (!isAdminAuthorized((await headers()).get("authorization"))) throw new Error("Not authorized");
}

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function parseId(id: unknown): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new Error("Invalid song id");
  return n;
}

function isUniqueViolation(err: unknown): boolean {
  // Drizzle wraps the driver error; postgres.js puts the SQLSTATE in `code`.
  for (let e: unknown = err; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: unknown }).code === "23505") return true;
  }
  return false;
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

/**
 * One spelling per artist. Returns the artist name to save, or a FormState asking
 * "is it the same artist?" when an existing artist is only similar. `excludeSongId`: the
 * song being edited, so its own current spelling does not count as "existing".
 */
async function resolveArtist(
  artist: string,
  choice: FormDataEntryValue | null,
  excludeSongId?: number,
): Promise<{ artist: string } | { ask: FormState }> {
  const others = await db
    .selectDistinct({ artist: songs.artist })
    .from(songs)
    .where(excludeSongId ? ne(songs.id, excludeSongId) : undefined);
  const match = matchArtist(artist, others.map((r) => r.artist));
  if (match.exact) return { artist: match.exact };
  if (match.similar && choice === "use") return { artist: match.similar };
  if (match.similar && choice !== "keep") {
    return {
      ask: {
        ok: false,
        message: `“${match.similar}” is already in the list. Is “${artist}” the same artist?`,
        similarArtist: match.similar,
      },
    };
  }
  return { artist };
}

export async function addSong(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  let artist = clean(formData.get("artist"));
  const title = clean(formData.get("title"));
  // "" = detect from the lyrics later (lyrics script); anything else must be a known language.
  const rawLanguage = clean(formData.get("language"));
  if (rawLanguage && !isSongLanguage(rawLanguage)) return { ok: false, message: "Unknown language." };
  const language = isSongLanguage(rawLanguage) ? rawLanguage : null;

  if (!artist || !title) return { ok: false, message: "Artist and title are both required." };
  if (artist.length > MAX_NAME || title.length > MAX_NAME) {
    return { ok: false, message: `Keep artist and title under ${MAX_NAME} characters.` };
  }

  const resolved = await resolveArtist(artist, formData.get("artistChoice"));
  if ("ask" in resolved) return resolved.ask;
  artist = resolved.artist;

  try {
    await db.insert(songs).values({ artist, title, language });
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, message: `“${artist} — ${title}” is already in the list.` };
    console.error("addSong failed", err);
    return { ok: false, message: "Could not save the song. Try again." };
  }

  revalidateAll();
  const open = await getOpenSession();
  return {
    ok: true,
    message: `Added “${artist} — ${title}”. It’s in the list now, marked “no lyrics”, until you run the lyrics script.`,
    ...(open ? { link: { href: `/sessions/${open.id}`, label: "Vote for it for the next session →" } } : {}),
  };
}

/**
 * Rename an artist on every song. Renaming to an existing artist (any case) merges the two
 * under that artist's spelling. Refused, with nothing changed, when the merge would put two
 * songs with the same title under one artist (the database allows only one).
 */
export async function renameArtist(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const from = clean(formData.get("from"));
  let to = clean(formData.get("to"));

  if (!from || !to) return { ok: false, message: "Choose the artist and type the new name." };
  if (to.length > MAX_NAME) return { ok: false, message: `Keep the name under ${MAX_NAME} characters.` };
  if (to === from) return { ok: false, message: "The new name is the same as the old one." };

  const songsOf = (artist: string) =>
    db.select({ id: songs.id, title: songs.title }).from(songs).where(eq(songs.artist, artist));
  const fromSongs = await songsOf(from);
  if (fromSongs.length === 0) return { ok: false, message: `No songs by “${from}” any more. Reload the page.` };

  // Merging into an existing artist: use that artist's spelling. The old artist itself is
  // left out, so a pure case fix ("oasis" → "Oasis") is not snapped back.
  const others = (await db.selectDistinct({ artist: songs.artist }).from(songs))
    .map((r) => r.artist)
    .filter((a) => a !== from && a.toLowerCase() === to.toLowerCase());
  if (others.length > 0) to = others[0];

  // Same title under the target artist: those songs are duplicates of existing ones.
  const targetSongs = new Map(
    (
      await db
        .select({ id: songs.id, title: songs.title })
        .from(songs)
        .where(and(sql`lower(${songs.artist}) = lower(${to})`, sql`${songs.artist} <> ${from}`))
    ).map((r) => [r.title.toLowerCase(), r.id]),
  );
  const clashes = fromSongs.filter((s) => targetSongs.has(s.title.toLowerCase()));
  if (clashes.length > 0 && formData.get("mergeDuplicates") !== "yes") {
    const titles = clashes.map((s) => `“${s.title}”`).join(", ");
    return {
      ok: false,
      message: `“${to}” already has ${titles}. Rename and merge ${clashes.length === 1 ? "it" : "them"} into the existing ${clashes.length === 1 ? "song" : "songs"}? Votes and lyrics are kept.`,
      mergeDuplicates: clashes.length,
    };
  }

  let renamed: number;
  const merged = { moved: 0, duplicates: 0 };
  try {
    // One transaction: merge the duplicates into the existing songs, then rename the rest.
    renamed = await db.transaction(async (tx) => {
      for (const song of clashes) {
        const r = await mergeSongIn(tx, song.id, targetSongs.get(song.title.toLowerCase())!);
        merged.moved += r.moved;
        merged.duplicates += r.duplicates;
      }
      const rows = await tx.update(songs).set({ artist: to }).where(eq(songs.artist, from)).returning({ id: songs.id });
      return rows.length;
    });
  } catch (err) {
    // A clashing song was added meanwhile; the transaction rolled back, so nothing changed.
    if (isUniqueViolation(err)) return { ok: false, message: `Nothing renamed: “${to}” just got a song with the same title. Try again.` };
    if (err instanceof MergeError) return { ok: false, message: `Nothing renamed: ${err.message} Reload the page.` };
    throw err;
  }
  revalidateAll();
  const songsWord = (n: number) => `${n} song${n === 1 ? "" : "s"}`;
  const mergedNote =
    clashes.length > 0 ? ` Merged ${songsWord(clashes.length)} into existing ones: ${describeMerge(merged)}` : "";
  return {
    ok: true,
    message:
      targetSongs.size > 0 || others.length > 0
        ? `Moved ${songsWord(renamed)} from “${from}” to “${to}”.${mergedNote}`
        : `Renamed “${from}” to “${to}” on ${songsWord(renamed)}.`,
  };
}

/**
 * Fix a song's artist and/or title. A song whose lyrics were not found (or failed) goes
 * back to `pending`, so the next lyrics:fetch run searches again under the new name.
 * Lyrics already saved are kept.
 */
export async function updateSongDetails(id: number, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const songId = parseId(id);
  let artist = clean(formData.get("artist"));
  const title = clean(formData.get("title"));

  if (!artist || !title) return { ok: false, message: "Artist and title are both required." };
  if (artist.length > MAX_NAME || title.length > MAX_NAME) {
    return { ok: false, message: `Keep artist and title under ${MAX_NAME} characters.` };
  }

  const [current] = await db
    .select({ artist: songs.artist, title: songs.title, status: songs.lyricsStatus })
    .from(songs)
    .where(eq(songs.id, songId));
  if (!current) return { ok: false, message: "This song no longer exists." };

  const resolved = await resolveArtist(artist, formData.get("artistChoice"), songId);
  if ("ask" in resolved) return resolved.ask;
  artist = resolved.artist;
  if (artist === current.artist && title === current.title) return { ok: false, message: "Nothing changed." };

  const retry = current.status === "not_found" || current.status === "error";
  try {
    await db
      .update(songs)
      .set({ artist, title, ...(retry ? { lyricsStatus: "pending" as const, lastError: null } : {}) })
      .where(eq(songs.id, songId));
  } catch (err) {
    if (isUniqueViolation(err)) {
      const [existing] = await db
        .select({ id: songs.id, artist: songs.artist, title: songs.title })
        .from(songs)
        .where(
          and(sql`lower(${songs.artist}) = lower(${artist})`, sql`lower(${songs.title}) = lower(${title})`, ne(songs.id, songId)),
        );
      const label = existing ? `${existing.artist} — ${existing.title}` : `${artist} — ${title}`;
      return {
        ok: false,
        message: `“${label}” is already in the list.`,
        ...(existing ? { mergeInto: { id: existing.id, label } } : {}),
      };
    }
    console.error("updateSongDetails failed", err);
    return { ok: false, message: "Could not save. Try again." };
  }

  revalidateAll();
  return {
    ok: true,
    message: `Saved as “${artist} — ${title}”.${retry ? " Status is back to pending: run the lyrics script to search again." : ""}`,
    saved: { artist, title },
  };
}

export async function saveLyrics(id: number, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const songId = parseId(id);
  const raw = formData.get("lyrics");
  const lyrics = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").trim() : "";

  if (!lyrics) return { ok: false, message: "Lyrics are empty. Use “Re-fetch” to clear them instead." };
  if (lyrics.length > MAX_LYRICS) return { ok: false, message: "Lyrics are too long." };

  const updated = await db
    .update(songs)
    .set({ lyricsMd: lyrics, lyricsStatus: "manual", lyricsSource: "manual", lastError: null })
    .where(eq(songs.id, songId))
    .returning({ id: songs.id });
  if (updated.length === 0) return { ok: false, message: "This song no longer exists." };

  revalidateAll();
  return { ok: true, message: "Saved. Status is now “manual”; the script will never overwrite it." };
}

/** Set the language by hand; "" clears it so the lyrics script detects it again. */
export async function setLanguage(id: number, formData: FormData) {
  await requireAdmin();
  const songId = parseId(id);
  const raw = clean(formData.get("language"));
  if (raw && !isSongLanguage(raw)) throw new Error("Unknown language");
  await db
    .update(songs)
    .set({ language: isSongLanguage(raw) ? raw : null })
    .where(eq(songs.id, songId));
  revalidateAll();
}

export async function markReviewed(id: number) {
  await requireAdmin();
  const songId = parseId(id);
  await db
    .update(songs)
    .set({ lyricsStatus: "found" })
    .where(and(eq(songs.id, songId), eq(songs.lyricsStatus, "needs_review")));
  revalidateAll();
}

export async function resetForRefetch(id: number) {
  await requireAdmin();
  const songId = parseId(id);
  await db
    .update(songs)
    .set({ lyricsMd: null, lyricsStatus: "pending", lyricsSource: null, lastError: null })
    .where(eq(songs.id, songId));
  revalidateAll();
}

/**
 * Merge this song into another (form field "into": the other song's id): its votes move
 * there, and its lyrics if the other has none. Then opens the other song.
 */
export async function mergeSongs(fromId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const from = parseId(fromId);
  const into = Number(formData.get("into"));
  if (!Number.isInteger(into) || into <= 0) return { ok: false, message: "Choose the song to merge into." };
  let result;
  try {
    result = await mergeSong(from, into);
  } catch (err) {
    if (err instanceof MergeError) return { ok: false, message: err.message };
    console.error("mergeSongs failed", err);
    return { ok: false, message: "Could not merge. Try again." };
  }
  revalidateAll();
  redirect(`/admin/songs/${into}?merged=${result.moved}.${result.duplicates}`);
}

export async function deleteSong(id: number) {
  await requireAdmin();
  const songId = parseId(id);
  await db.delete(songs).where(eq(songs.id, songId));
  revalidateAll();
  redirect("/admin");
}
