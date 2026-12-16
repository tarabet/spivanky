import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { db } from "@/db";
import { songs } from "@/db/schema";
import { getArtistOptions } from "@/lib/songs";
import { deleteSong, markReviewed, resetForRefetch, saveLyrics, setLanguage, updateSongDetails } from "../../actions";
import { LanguageSelect } from "./LanguageSelect";
import { LyricsEditor } from "./LyricsEditor";
import { SongActions } from "./SongActions";
import { SongDetailsForm } from "./SongDetailsForm";

export const metadata: Metadata = { title: "Edit song · Admin" };

export default function EditSongPage(props: PageProps<"/admin/songs/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
      <Link href="/admin" className="inline-block py-2 text-sm text-zinc-600 underline dark:text-zinc-400">
        ← All songs
      </Link>
      <Suspense fallback={<p className="text-zinc-500">Loading song…</p>}>
        <SongEditor params={props.params} />
      </Suspense>
    </main>
  );
}

async function SongEditor({ params }: { params: PageProps<"/admin/songs/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const songId = Number(id);
  if (!Number.isInteger(songId) || songId <= 0) notFound();

  const [[song], artists] = await Promise.all([
    db.select().from(songs).where(eq(songs.id, songId)),
    getArtistOptions(),
  ]);
  if (!song) notFound();

  const label = `${song.artist} — ${song.title}`;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">{song.title}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">{song.artist}</p>
        <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
          <StatusBadge status={song.lyricsStatus} />
          {song.lyricsSource && <span>source: {song.lyricsSource}</span>}
          <span>fetch attempts: {song.fetchAttempts}</span>
          <span>updated: {song.updatedAt.toISOString().slice(0, 16).replace("T", " ")} UTC</span>
        </div>
        {/* key: re-sync the select after the value changes on the server */}
        <LanguageSelect key={song.language ?? "none"} value={song.language} save={setLanguage.bind(null, song.id)} />
        {song.lyricsStatus === "needs_review" && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            These lyrics came from the LLM and may be wrong. Read them, fix anything off, then save or mark reviewed.
          </p>
        )}
        {song.lastError && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
            Last error: {song.lastError}
          </p>
        )}
      </header>

      <details
        open={song.lyricsStatus === "pending" || song.lyricsStatus === "not_found" || song.lyricsStatus === "error"}
        className="rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-800"
      >
        <summary className="cursor-pointer font-semibold">Fix artist / title</summary>
        <div className="mt-4">
          <SongDetailsForm
            artist={song.artist}
            title={song.title}
            artists={artists}
            retryNote={song.lyricsStatus === "not_found" || song.lyricsStatus === "error"}
            save={updateSongDetails.bind(null, song.id)}
          />
        </div>
      </details>

      <SongActions
        label={label}
        canMarkReviewed={song.lyricsStatus === "needs_review"}
        markReviewed={markReviewed.bind(null, song.id)}
        refetch={resetForRefetch.bind(null, song.id)}
        remove={deleteSong.bind(null, song.id)}
      />

      {/* key: after "Re-fetch" clears the lyrics, the editor starts over empty */}
      <LyricsEditor
        key={song.lyricsMd === null ? "empty" : "filled"}
        initial={song.lyricsMd ?? ""}
        save={saveLyrics.bind(null, song.id)}
      />
    </div>
  );
}
