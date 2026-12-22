import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BackButton } from "@/components/BackButton";
import { HomeButton } from "@/components/HomeButton";
import { formatSessionDate, formatShortDate, sessionHeading } from "@/lib/sessionFormat";
import { getMyVotes, getSession, getSessionStatus, getVoteCounts, type SessionStatus, todayInBerlin } from "@/lib/sessions";
import { getPublicSongs } from "@/lib/songs";
import { VoteList } from "./VoteList";

export async function generateMetadata(props: PageProps<"/sessions/[id]">): Promise<Metadata> {
  await connection();
  const { id } = await props.params;
  const session = await getSession(Number(id));
  return { title: session ? `Vote: ${sessionHeading(session)}` : "Session not found" };
}

export default function SessionPage(props: PageProps<"/sessions/[id]">) {
  return (
    <main className="mx-auto w-full max-w-2xl pb-[max(2rem,env(safe-area-inset-bottom))]">
      <nav className="flex min-h-14 items-center justify-between gap-2 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1">
        <BackButton />
        <HomeButton />
      </nav>
      <Suspense fallback={<p className="px-4 py-8 text-zinc-500">Loading…</p>}>
        <Session params={props.params} />
      </Suspense>
    </main>
  );
}

function statusText(status: SessionStatus, date: string, today: string): string {
  const year = today.slice(0, 4);
  switch (status.kind) {
    case "open":
      return date === today
        ? "Voting is open until midnight tonight. Tick the songs you want to sing."
        : `Voting is open until the end of ${formatShortDate(date, year)}. Tick the songs you want to sing.`;
    case "closed":
      return "Voting is closed.";
    case "past":
      return "This session has taken place. Voting is closed.";
    case "later":
      return `Voting opens after ${formatShortDate(status.opensAfter, year)}.`;
  }
}

async function Session({ params }: { params: PageProps<"/sessions/[id]">["params"] }) {
  await connection(); // votes change all the time
  const { id } = await params;
  const session = await getSession(Number(id));
  if (!session) notFound();

  const today = todayInBerlin();
  const year = today.slice(0, 4);
  const [status, songs, counts, mine] = await Promise.all([
    getSessionStatus(session, today),
    getPublicSongs(),
    getVoteCounts(session.id),
    getMyVotes(session.id),
  ]);
  const titled = Boolean(session.title?.trim());

  return (
    <>
      <header className="px-4 pb-2">
        <h1 className="text-3xl font-bold leading-tight tracking-tight">{sessionHeading(session, year)}</h1>
        {titled && <p className="mt-1 text-lg text-zinc-600 dark:text-zinc-400">{formatSessionDate(session.date, year)}</p>}
        {session.notes?.trim() && <p className="mt-2 whitespace-pre-line text-base">{session.notes.trim()}</p>}
        <p
          className={`mt-3 rounded-xl px-4 py-3 text-base ${
            status.kind === "open"
              ? "bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100"
              : "bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          {statusText(status, session.date, today)}
        </p>
        <Link
          href={`/sessions/${session.id}/results`}
          className="mt-2 inline-flex min-h-11 items-center text-base font-medium underline underline-offset-4"
        >
          See results →
        </Link>
      </header>
      <VoteList sessionId={session.id} songs={songs} counts={counts} mine={mine} open={status.kind === "open"} />
    </>
  );
}
