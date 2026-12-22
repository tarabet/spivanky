import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { HomeButton } from "@/components/HomeButton";
import { formatSessionDate } from "@/lib/sessionFormat";
import { getSessionStatus, listSessions, todayInBerlin } from "@/lib/sessions";
import { createSession } from "./actions";
import { SessionForm } from "./SessionForm";
import { SessionStatusBadge } from "./SessionStatusBadge";

export const metadata: Metadata = { title: "Admin · Sessions" };

/** The next Saturday from `today` (today itself if it is a Saturday), "YYYY-MM-DD". */
function nextSaturday(today: string): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}

export default function AdminSessionsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-4 py-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Sessions</h1>
        <span className="flex items-center gap-4 text-sm">
          <Link href="/admin" className="text-zinc-600 underline dark:text-zinc-400">
            ← Songs
          </Link>
          <HomeButton />
        </span>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">New session</h2>
        <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
          <NewSession />
        </Suspense>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">All sessions</h2>
        <Suspense fallback={<p className="text-zinc-500">Loading sessions…</p>}>
          <SessionList />
        </Suspense>
      </section>
    </main>
  );
}

async function NewSession() {
  await connection(); // the default date depends on today
  return (
    <SessionForm
      initial={{ date: nextSaturday(todayInBerlin()), title: "", notes: "" }}
      save={createSession}
      submitLabel="Create session"
      resetOnSuccess
    />
  );
}

async function SessionList() {
  await connection();
  const today = todayInBerlin();
  const rows = await listSessions();
  if (rows.length === 0) return <p className="text-zinc-500">No sessions yet.</p>;
  const statuses = await Promise.all(rows.map((s) => getSessionStatus(s, today)));

  return (
    <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {rows.map((s, i) => (
        <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
          <Link href={`/admin/sessions/${s.id}`} className="min-w-0 flex-1 basis-60">
            <span className="block font-semibold underline-offset-4 hover:underline">
              {formatSessionDate(s.date, today.slice(0, 4))}
              {s.title && <span className="font-normal text-zinc-600 dark:text-zinc-400"> · {s.title}</span>}
            </span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {s.votes} {s.votes === 1 ? "vote" : "votes"} · {s.voters} {s.voters === 1 ? "device" : "devices"}
            </span>
          </Link>
          <SessionStatusBadge status={statuses[i]} />
          <span className="flex gap-3 text-sm">
            <Link href={`/sessions/${s.id}`} className="underline">
              Voting
            </Link>
            <Link href={`/sessions/${s.id}/results`} className="underline">
              Results
            </Link>
          </span>
        </li>
      ))}
    </ul>
  );
}
