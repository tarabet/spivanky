import Link from "next/link";
import { connection } from "next/server";
import { formatSessionDate } from "@/lib/sessionFormat";
import { getMyVotes, getNextSession, isVotable, todayInBerlin } from "@/lib/sessions";

/** Main-page button to the nearest session. Nothing when no session is coming up. */
export async function NextSessionButton() {
  await connection(); // sessions and votes change; also reads the voter cookie
  const today = todayInBerlin();
  const session = await getNextSession(today);
  if (!session) return null;

  const date = formatSessionDate(session.date, today.slice(0, 4));
  const title = session.title?.trim();
  const when = title ? `${title} · ${date}` : date;

  if (!isVotable(session, today)) {
    return (
      <Link
        href={`/sessions/${session.id}/results`}
        className="mx-4 mt-3 block rounded-xl bg-zinc-100 px-4 py-3 text-zinc-700 active:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:active:bg-zinc-800"
      >
        <span className="block text-lg font-semibold">Next session: {when}</span>
        <span className="block text-base">Voting closed · see the results →</span>
      </Link>
    );
  }

  const picked = (await getMyVotes(session.id)).length;
  return (
    <Link
      href={`/sessions/${session.id}`}
      className="mx-4 mt-3 block rounded-xl bg-green-700 px-4 py-3 text-white active:bg-green-800"
    >
      <span className="block text-lg font-semibold">Vote for the next session →</span>
      <span className="block text-base text-green-50">
        {when}
        {picked > 0 && ` · you picked ${picked}`}
      </span>
    </Link>
  );
}
