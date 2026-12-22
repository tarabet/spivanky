import { asc, count, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { db } from "@/db";
import { LYRICS_STATUSES, type LyricsStatus, songs } from "@/db/schema";
import { likelyDuplicates } from "@/lib/artists";
import { LANGUAGE_LABELS } from "@/lib/language";
import { getArtistOptions } from "@/lib/songs";
import { AddSongForm } from "./AddSongForm";
import { RenameArtistForm } from "./RenameArtistForm";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-4 py-6">
      <header className="flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-bold">Spivanky admin</h1>
        <span className="flex gap-4 text-sm">
          <Link href="/admin/sessions" className="font-medium underline">
            Sessions
          </Link>
          <Link href="/" className="text-zinc-600 underline dark:text-zinc-400">
            Public list →
          </Link>
        </span>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Add a song</h2>
        {/* The form works before the artist list arrives, just without suggestions. */}
        <Suspense fallback={<AddSongForm artists={[]} />}>
          <AddSongWithArtists />
        </Suspense>
      </section>

      <details className="group rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <summary className="cursor-pointer text-lg font-semibold">Fix artist names</summary>
        <div className="mt-4">
          <Suspense fallback={<p className="text-zinc-500">Loading artists…</p>}>
            <RenameArtists />
          </Suspense>
        </div>
      </details>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Songs</h2>
        <Suspense fallback={<p className="text-zinc-500">Loading songs…</p>}>
          <SongTable searchParams={props.searchParams} />
        </Suspense>
      </section>
    </main>
  );
}

/** All artists with their song counts, for the Artist field's suggestions (a few hundred at most). */
async function AddSongWithArtists() {
  await connection();
  return <AddSongForm artists={await getArtistOptions()} />;
}

async function RenameArtists() {
  await connection();
  const artists = await getArtistOptions(); // same query as above, run once per request (cache)
  return <RenameArtistForm artists={artists} duplicates={likelyDuplicates(artists)} />;
}

function isStatus(value: unknown): value is LyricsStatus {
  return typeof value === "string" && (LYRICS_STATUSES as readonly string[]).includes(value);
}

async function SongTable({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await connection(); // always read the database at request time, never at build
  const { status } = await searchParams;
  const filter = isStatus(status) ? status : null;

  const [rows, counts] = await Promise.all([
    db
      .select()
      .from(songs)
      .where(filter ? eq(songs.lyricsStatus, filter) : undefined)
      .orderBy(desc(songs.createdAt), asc(songs.artist)),
    db.select({ status: songs.lyricsStatus, n: count() }).from(songs).groupBy(songs.lyricsStatus),
  ]);

  const countBy = new Map(counts.map((c) => [c.status, c.n]));
  const total = counts.reduce((sum, c) => sum + c.n, 0);

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-2" aria-label="Filter by status">
        <Chip href="/admin" active={!filter} label="all" n={total} />
        {LYRICS_STATUSES.map((s) => (
          <Chip key={s} href={`/admin?status=${s}`} active={filter === s} label={s.replace("_", " ")} n={countBy.get(s) ?? 0} />
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="text-zinc-500">{filter ? "No songs with this status." : "No songs yet. Add the first one above."}</p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {rows.map((song) => (
            <li key={song.id}>
              <Link
                href={`/admin/songs/${song.id}`}
                className="flex flex-col gap-1 px-4 py-3 hover:bg-zinc-50 sm:flex-row sm:items-center sm:gap-4 dark:hover:bg-zinc-900"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{song.title}</span>
                  <span className="block truncate text-sm text-zinc-600 dark:text-zinc-400">{song.artist}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <StatusBadge status={song.lyricsStatus} />
                  {song.lyricsSource && <span>{song.lyricsSource}</span>}
                  <span>{song.language ? LANGUAGE_LABELS[song.language] : "language ?"}</span>
                  <time dateTime={song.createdAt.toISOString()}>{song.createdAt.toISOString().slice(0, 10)}</time>
                </span>
                {song.lastError && (
                  <span className="text-xs text-red-700 sm:max-w-56 sm:truncate dark:text-red-400" title={song.lastError}>
                    {song.lastError}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Chip({ href, active, label, n }: { href: string; active: boolean; label: string; n: number }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-full border px-3 py-1.5 text-sm ${
        active
          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
          : "border-zinc-300 dark:border-zinc-700"
      }`}
    >
      {label} <span className="opacity-60">{n}</span>
    </Link>
  );
}
