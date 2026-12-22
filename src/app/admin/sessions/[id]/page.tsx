import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { HomeButton } from "@/components/HomeButton";
import { formatSessionDate } from "@/lib/sessionFormat";
import { getSession, getSessionDevices, getSessionStatus, getSessionTotals, todayInBerlin } from "@/lib/sessions";
import { deleteDeviceVotes, deleteSession, setVotingClosed, updateSession } from "../actions";
import { ConfirmButton } from "../ConfirmButton";
import { SessionForm } from "../SessionForm";
import { SessionStatusBadge } from "../SessionStatusBadge";

export const metadata: Metadata = { title: "Admin · Session" };

const berlinTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export default function AdminSessionPage(props: PageProps<"/admin/sessions/[id]">) {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-4 py-6">
      <div className="flex items-center justify-between gap-4">
        <Link href="/admin/sessions" className="text-sm text-zinc-600 underline dark:text-zinc-400">
          ← Sessions
        </Link>
        <HomeButton />
      </div>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <SessionAdmin params={props.params} />
      </Suspense>
    </main>
  );
}

async function SessionAdmin({ params }: { params: PageProps<"/admin/sessions/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const session = await getSession(Number(id));
  if (!session) notFound();

  const today = todayInBerlin();
  const [status, totals, devices] = await Promise.all([
    getSessionStatus(session, today),
    getSessionTotals(session.id),
    getSessionDevices(session.id),
  ]);
  const date = formatSessionDate(session.date, today.slice(0, 4));
  const label = session.title ? `${date} · ${session.title}` : date;

  return (
    <>
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">
          {date}
          {session.title && <span className="font-normal text-zinc-600 dark:text-zinc-400"> · {session.title}</span>}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <SessionStatusBadge status={status} />
          <span>
            {totals.votes} {totals.votes === 1 ? "vote" : "votes"} · {totals.voters}{" "}
            {totals.voters === 1 ? "device" : "devices"}
          </span>
          <Link href={`/sessions/${session.id}`} className="underline">
            Voting page
          </Link>
          <Link href={`/sessions/${session.id}/results`} className="underline">
            Results
          </Link>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Details</h2>
        <SessionForm
          initial={{ date: session.date, title: session.title ?? "", notes: session.notes ?? "" }}
          save={updateSession.bind(null, session.id)}
          submitLabel="Save"
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Voting</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {session.votingClosed
            ? "Closed: people see the counts but cannot vote."
            : "Voting is open for the nearest session until the end of its day. Close it earlier, e.g. once the chords are ready."}
        </p>
        <div className="flex flex-wrap gap-3">
          {session.votingClosed ? (
            <ConfirmButton action={setVotingClosed.bind(null, session.id, false)}>Reopen voting</ConfirmButton>
          ) : (
            <ConfirmButton
              action={setVotingClosed.bind(null, session.id, true)}
              confirm={`Close voting for ${label}? People will see the counts but cannot vote.`}
            >
              Close voting
            </ConfirmButton>
          )}
          <ConfirmButton
            action={deleteSession.bind(null, session.id)}
            tone="danger"
            confirm={
              totals.votes > 0
                ? `Delete ${label} and its ${totals.votes} ${totals.votes === 1 ? "vote" : "votes"} for good?`
                : `Delete ${label}?`
            }
          >
            Delete session
          </ConfirmButton>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Devices</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Each device that voted, newest first (Berlin time). Many new devices within a minute or two may be spam:
          delete their votes.
        </p>
        {devices.length === 0 ? (
          <p className="text-zinc-500">No votes yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-zinc-600 dark:text-zinc-400">
                <tr>
                  <th className="py-2 pr-4 font-medium">Device</th>
                  <th className="py-2 pr-4 font-medium">Votes</th>
                  <th className="py-2 pr-4 font-medium">First vote</th>
                  <th className="py-2 pr-4 font-medium">Last vote</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {devices.map((d) => (
                  <tr key={d.clientId}>
                    <td className="py-2 pr-4 font-mono">{d.clientId.slice(0, 8)}</td>
                    <td className="py-2 pr-4 tabular-nums">{d.votes}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{berlinTime.format(d.firstVote)}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{berlinTime.format(d.lastVote)}</td>
                    <td className="py-2 text-right">
                      <ConfirmButton
                        action={deleteDeviceVotes.bind(null, session.id, d.clientId)}
                        tone="danger"
                        small
                        confirm={`Delete the ${d.votes} ${d.votes === 1 ? "vote" : "votes"} of device ${d.clientId.slice(0, 8)}?`}
                      >
                        Delete votes
                      </ConfirmButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
