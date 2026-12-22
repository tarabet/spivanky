import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { HomeButton } from "@/components/HomeButton";
import { formatSessionDate, sessionHeading } from "@/lib/sessionFormat";
import {
  getResults,
  getSession,
  getSessionStatus,
  getSessionTotals,
  rankResults,
  todayInBerlin,
} from "@/lib/sessions";
import { CopyResults } from "./CopyResults";

export async function generateMetadata(props: PageProps<"/sessions/[id]/results">): Promise<Metadata> {
  await connection();
  const { id } = await props.params;
  const session = await getSession(Number(id));
  return { title: session ? `Results: ${sessionHeading(session)}` : "Session not found" };
}

export default function ResultsPage(props: PageProps<"/sessions/[id]/results">) {
  return (
    <main className="mx-auto w-full max-w-2xl pb-[max(2rem,env(safe-area-inset-bottom))]">
      <Suspense fallback={<p className="px-4 py-8 text-zinc-500">Loading results…</p>}>
        <Results params={props.params} />
      </Suspense>
    </main>
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

async function Results({ params }: { params: PageProps<"/sessions/[id]/results">["params"] }) {
  await connection(); // votes change while voting is open
  const { id } = await params;
  const session = await getSession(Number(id));
  if (!session) notFound();

  const today = todayInBerlin();
  const year = today.slice(0, 4);
  const [status, rows, totals] = await Promise.all([
    getSessionStatus(session, today),
    getResults(session.id),
    getSessionTotals(session.id),
  ]);
  const ranked = rankResults(rows);
  const needLyrics = rows.filter((r) => !r.hasLyrics).length;
  const open = status.kind === "open";
  const date = formatSessionDate(session.date, year);
  const title = session.title?.trim();
  const when = title ? `${title} · ${date}` : date;

  const copyText = [
    when,
    ...ranked.map((r) => `${r.place}. ${r.title} — ${r.artist} (${r.votes})${r.hasLyrics ? "" : " — needs lyrics"}`),
  ].join("\n");

  return (
    <>
      <nav className="flex min-h-14 items-center justify-between gap-2 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1">
        <Link
          href={status.kind === "past" ? "/" : `/sessions/${session.id}`}
          className="-ml-2 flex h-11 items-center gap-1 rounded-lg px-3 text-lg font-medium active:bg-zinc-200 dark:active:bg-zinc-800"
        >
          <span aria-hidden="true">←</span> {open ? "Back to voting" : "Back"}
        </Link>
        <HomeButton />
      </nav>

      <header className="px-4 pb-3">
        <h1 className="text-3xl font-bold leading-tight tracking-tight">Results</h1>
        <p className="mt-1 text-lg text-zinc-600 dark:text-zinc-400">{when}</p>
        {rows.length > 0 && (
          <p className="mt-3 text-base">
            {plural(totals.votes, "vote", "votes")} from {plural(totals.voters, "device", "devices")} ·{" "}
            {plural(rows.length, "song", "songs")}
            {needLyrics > 0 && (
              <>
                {" · "}
                <span className="font-semibold text-amber-800 dark:text-amber-300">
                  {needLyrics} {needLyrics === 1 ? "needs" : "need"} lyrics
                </span>
              </>
            )}
          </p>
        )}
        <p
          className={`mt-3 rounded-xl px-4 py-3 text-base ${
            open
              ? "bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100"
              : "bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          {open ? "Voting is still open, so results may change. Reload to see the latest votes." : "Final results."}
        </p>
        {rows.length > 0 && (
          <div className="mt-3">
            <CopyResults text={copyText} />
          </div>
        )}
      </header>

      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-zinc-500">No votes yet.</p>
      ) : (
        <ol className="divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {ranked.map((r) => (
            <li key={r.songId}>
              <Link
                href={`/songs/${r.songId}`}
                className="flex min-h-14 items-center gap-3 px-4 py-3 active:bg-zinc-100 dark:active:bg-zinc-900"
              >
                <span className="w-7 shrink-0 text-right text-lg tabular-nums text-zinc-500">{r.place}.</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-semibold leading-snug">
                    {r.title}
                    {!r.hasLyrics && (
                      <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-medium text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                        needs lyrics
                      </span>
                    )}
                  </span>
                  <span className="block text-base text-zinc-600 dark:text-zinc-400">{r.artist}</span>
                </span>
                <span
                  className="shrink-0 text-right text-lg font-semibold tabular-nums"
                  aria-label={plural(r.votes, "vote", "votes")}
                >
                  {r.votes}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
