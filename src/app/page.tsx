import { connection } from "next/server";
import { Suspense } from "react";
import { getPublicSongs } from "@/lib/songs";
import { SongList } from "./SongList";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-2xl pb-[env(safe-area-inset-bottom)]">
      <header className="px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-1">
        <h1 className="text-3xl font-bold tracking-tight">Spivanky</h1>
      </header>
      <Suspense fallback={<p className="px-4 py-8 text-zinc-500">Loading songs…</p>}>
        <Songs />
      </Suspense>
    </main>
  );
}

async function Songs() {
  await connection(); // fresh on every request: the lyrics script writes straight to the DB
  return <SongList songs={await getPublicSongs()} />;
}
