// Fixed link to share once: /sessions/next goes to the nearest session dated today or
// later, or to the song list when none is coming up.

import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getNextSession } from "@/lib/sessions";

export async function GET() {
  await connection(); // never prerender: the nearest session changes over time
  const session = await getNextSession();
  redirect(session ? `/sessions/${session.id}` : "/");
}
