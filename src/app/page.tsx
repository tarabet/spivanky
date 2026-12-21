import { connection } from "next/server";
import { Suspense } from "react";
import { isSongLanguage } from "@/lib/language";
import { getPublicSongs } from "@/lib/songs";
import { NextSessionButton } from "./NextSessionButton";
import { SongList } from "./SongList";

export default function HomePage(props: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-2xl pb-[env(safe-area-inset-bottom)]">
      <header className="px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-1">
        <h1 className="text-3xl font-bold tracking-tight">Spivanky</h1>
      </header>
      {/* Own boundary: the song list never waits for it; nothing shows while it loads. */}
      <Suspense fallback={null}>
        <NextSessionButton />
      </Suspense>
      <Suspense fallback={<p className="px-4 py-8 text-zinc-500">Loading songs…</p>}>
        <Songs searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Songs({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection(); // fresh on every request: the lyrics script writes straight to the DB
  // ?lang=uk|en|other keeps the chosen filter when coming back from a song.
  const { lang } = await searchParams;
  return <SongList songs={await getPublicSongs()} initialLanguage={isSongLanguage(lang) ? lang : null} />;
}
