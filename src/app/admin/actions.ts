"use server";

// Admin mutations. No accounts (decision 0001-no-auth-private-link); when ADMIN_PASSWORD
// is set, every action checks the Basic Auth password itself (see src/proxy.ts for why).
// Input is always validated.

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { songs } from "@/db/schema";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { isSongLanguage } from "@/lib/language";

export type FormState = { ok: boolean; message: string } | null;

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

export async function addSong(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const artist = clean(formData.get("artist"));
  const title = clean(formData.get("title"));
  // "" = detect from the lyrics later (lyrics script); anything else must be a known language.
  const rawLanguage = clean(formData.get("language"));
  if (rawLanguage && !isSongLanguage(rawLanguage)) return { ok: false, message: "Unknown language." };
  const language = isSongLanguage(rawLanguage) ? rawLanguage : null;

  if (!artist || !title) return { ok: false, message: "Artist and title are both required." };
  if (artist.length > MAX_NAME || title.length > MAX_NAME) {
    return { ok: false, message: `Keep artist and title under ${MAX_NAME} characters.` };
  }

  try {
    await db.insert(songs).values({ artist, title, language });
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, message: `“${artist} — ${title}” is already in the list.` };
    console.error("addSong failed", err);
    return { ok: false, message: "Could not save the song. Try again." };
  }

  revalidateAll();
  return { ok: true, message: `Added “${artist} — ${title}”. Run the lyrics script to fetch the text.` };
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

export async function deleteSong(id: number) {
  await requireAdmin();
  const songId = parseId(id);
  await db.delete(songs).where(eq(songs.id, songId));
  revalidateAll();
  redirect("/admin");
}
