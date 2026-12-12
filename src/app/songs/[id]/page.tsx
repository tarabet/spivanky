import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BackButton } from "@/components/BackButton";
import { FontSizeControl } from "@/components/FontSizeControl";
import { Lyrics } from "@/components/Lyrics";
import { WakeLock } from "@/components/WakeLock";
import { getPublicSong } from "@/lib/songs";

export async function generateMetadata(props: PageProps<"/songs/[id]">): Promise<Metadata> {
  await connection();
  const { id } = await props.params;
  const song = await getPublicSong(Number(id));
  return { title: song ? `${song.title} — ${song.artist}` : "Song not found" };
}

export default function SongPage(props: PageProps<"/songs/[id]">) {
  return (
    <main className="mx-auto w-full max-w-2xl pb-[max(2rem,env(safe-area-inset-bottom))]">
      <nav className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-zinc-200 bg-background/95 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur dark:border-zinc-800">
        <BackButton />
        <FontSizeControl />
      </nav>
      <Suspense fallback={<p className="px-5 py-8 text-zinc-500">Loading lyrics…</p>}>
        <Song params={props.params} />
      </Suspense>
    </main>
  );
}

async function Song({ params }: { params: PageProps<"/songs/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const song = await getPublicSong(Number(id));
  if (!song) notFound();

  return (
    <article className="px-5 pt-5">
      <header className="mb-6">
        <h1 className="text-3xl font-bold leading-tight tracking-tight">{song.title}</h1>
        <p className="mt-1 text-lg text-zinc-600 dark:text-zinc-400">{song.artist}</p>
      </header>
      <Lyrics markdown={song.lyricsMd} className="text-[length:var(--lyrics-size)]" />
      <WakeLock />
    </article>
  );
}
