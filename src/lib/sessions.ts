// Singing sessions ("співи") and votes for them. All the voting rules live here, so the
// header button, the voting page, the results and the vote action never disagree.
//
// Rules:
// - "Today" is the date in Europe/Berlin. A session is votable for its whole day, until
//   00:00 the next day, unless the admin closed voting early.
// - Only the nearest session dated today or later can be voted on.
// - One vote per device per song per session (unique index); no limit on songs.
// - Songs without lyrics can be voted for.

import { and, asc, count, countDistinct, desc, eq, gte, max, min } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { type Session, sessions, songs, votes } from "@/db/schema";
import { formatShortDate } from "@/lib/sessionFormat";
import { compareSongs, hasLyricsSql } from "@/lib/songs";
import { readVoterId } from "@/lib/voter";

const TIME_ZONE = "Europe/Berlin";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Berlin as "YYYY-MM-DD". `now` is for tests. */
export function todayInBerlin(now: Date = new Date()): string {
  const part = (type: string) => dayFormat.formatToParts(now).find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Can people vote for this session right now? Dates are "YYYY-MM-DD", so string order is date order. */
export function isVotable(session: Pick<Session, "date" | "votingClosed">, today: string = todayInBerlin()): boolean {
  return session.date >= today && !session.votingClosed;
}

/** The nearest session dated today or later (closed ones included, so pages can say so), or null. */
export const getNextSession = cache(async (today: string = todayInBerlin()): Promise<Session | null> => {
  const [row] = await db.select().from(sessions).where(gte(sessions.date, today)).orderBy(asc(sessions.date)).limit(1);
  return row ?? null;
});

/** The session people can vote on right now (nearest upcoming, not closed), or null. */
export async function getOpenSession(today: string = todayInBerlin()): Promise<Session | null> {
  const next = await getNextSession(today);
  return next && isVotable(next, today) ? next : null;
}

/** Is this the session people can vote on now: the nearest upcoming one, and not closed? */
export async function isOpenForVoting(session: Session, today: string = todayInBerlin()): Promise<boolean> {
  if (!isVotable(session, today)) return false;
  const next = await getNextSession(today);
  return next?.id === session.id;
}

export type SessionStatus =
  | { kind: "open" }
  | { kind: "closed" } // closed early by the admin
  | { kind: "past" }
  | { kind: "later"; opensAfter: string }; // a later session; voting opens after `opensAfter`

/** Where a session stands for voting today. Same rules as castVote. */
export async function getSessionStatus(session: Session, today: string = todayInBerlin()): Promise<SessionStatus> {
  if (session.date < today) return { kind: "past" };
  if (session.votingClosed) return { kind: "closed" };
  const next = await getNextSession(today);
  if (next && next.id !== session.id) return { kind: "later", opensAfter: next.date };
  return { kind: "open" };
}

export const getSession = cache(async (id: number): Promise<Session | null> => {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [row] = await db.select().from(sessions).where(eq(sessions.id, id));
  return row ?? null;
});

/** songId → votes, for one session. A plain object so it can go to client components. */
export const getVoteCounts = cache(async (sessionId: number): Promise<Record<number, number>> => {
  const rows = await db
    .select({ songId: votes.songId, n: count() })
    .from(votes)
    .where(eq(votes.sessionId, sessionId))
    .groupBy(votes.songId);
  return Object.fromEntries(rows.map((r) => [r.songId, r.n]));
});

/** Song IDs this device voted for in a session (from the voter cookie); empty if it never voted. */
export const getMyVotes = cache(async (sessionId: number): Promise<number[]> => {
  const voterId = await readVoterId();
  if (!voterId) return [];
  return getVotesOf(sessionId, voterId);
});

export async function getVotesOf(sessionId: number, voterId: string): Promise<number[]> {
  const rows = await db
    .select({ songId: votes.songId })
    .from(votes)
    .where(and(eq(votes.sessionId, sessionId), eq(votes.clientId, voterId)));
  return rows.map((r) => r.songId);
}

export type ResultRow = { songId: number; artist: string; title: string; votes: number; hasLyrics: boolean };

/** Songs voted for in a session: most votes first, then artist → title. */
export const getResults = cache(async (sessionId: number): Promise<ResultRow[]> => {
  const rows = await db
    .select({
      songId: songs.id,
      artist: songs.artist,
      title: songs.title,
      votes: count(),
      hasLyrics: hasLyricsSql.mapWith(Boolean),
    })
    .from(votes)
    .innerJoin(songs, eq(songs.id, votes.songId))
    .where(eq(votes.sessionId, sessionId))
    .groupBy(songs.id);
  return rows.sort((a, b) => b.votes - a.votes || compareSongs(a, b));
});

/** Total votes and distinct voters (devices) in one session. */
export const getSessionTotals = cache(async (sessionId: number): Promise<{ votes: number; voters: number }> => {
  const [row] = await db
    .select({ votes: count(), voters: countDistinct(votes.clientId) })
    .from(votes)
    .where(eq(votes.sessionId, sessionId));
  return row ?? { votes: 0, voters: 0 };
});

/** Places with ties shared ("1, 2, 2, 4") for rows already sorted by votes, highest first. */
export function rankResults<T extends { votes: number }>(rows: T[]): (T & { place: number })[] {
  let place = 0;
  return rows.map((row, i) => {
    if (i === 0 || rows[i - 1].votes !== row.votes) place = i + 1;
    return { ...row, place };
  });
}

export type SessionDevice = { clientId: string; votes: number; firstVote: Date; lastVote: Date };

/** Devices that voted in a session, newest first (for spotting and removing spam in admin). */
export async function getSessionDevices(sessionId: number): Promise<SessionDevice[]> {
  const rows = await db
    .select({
      clientId: votes.clientId,
      votes: count(),
      firstVote: min(votes.createdAt),
      lastVote: max(votes.createdAt),
    })
    .from(votes)
    .where(eq(votes.sessionId, sessionId))
    .groupBy(votes.clientId)
    .orderBy(desc(min(votes.createdAt)));
  return rows.map((r) => ({ ...r, firstVote: r.firstVote!, lastVote: r.lastVote! }));
}

export type SessionSummary = Session & { votes: number; voters: number };

/** All sessions, newest first, with their vote and voter (device) counts. */
export const listSessions = cache(async (): Promise<SessionSummary[]> => {
  return db
    .select({
      id: sessions.id,
      date: sessions.date,
      title: sessions.title,
      notes: sessions.notes,
      votingClosed: sessions.votingClosed,
      createdAt: sessions.createdAt,
      votes: count(votes.id),
      voters: countDistinct(votes.clientId),
    })
    .from(sessions)
    .leftJoin(votes, eq(votes.sessionId, sessions.id))
    .groupBy(sessions.id)
    .orderBy(desc(sessions.date));
});

export type VoteResult = { ok: true; voted: boolean; count: number } | { ok: false; message: string };

/**
 * Vote (`on`) or take the vote back for one song, as one device. Idempotent: voting twice
 * or removing a missing vote changes nothing. Returns the song's new vote count.
 */
export async function castVote(
  sessionId: number,
  songId: number,
  voterId: string,
  on: boolean,
  today: string = todayInBerlin(),
): Promise<VoteResult> {
  const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
  if (!session) return { ok: false, message: "This singing date no longer exists. Reload the page." };
  const status = await getSessionStatus(session, today);
  if (status.kind === "later") {
    return { ok: false, message: `Voting for this date opens after ${formatShortDate(status.opensAfter)}.` };
  }
  if (status.kind !== "open") return { ok: false, message: "Voting for this date is closed." };

  const [song] = await db.select({ id: songs.id }).from(songs).where(eq(songs.id, songId));
  if (!song) return { ok: false, message: "This song is no longer in the list. Reload the page." };

  if (on) {
    await db.insert(votes).values({ sessionId, songId, clientId: voterId }).onConflictDoNothing();
  } else {
    await db
      .delete(votes)
      .where(and(eq(votes.sessionId, sessionId), eq(votes.songId, songId), eq(votes.clientId, voterId)));
  }

  const [{ n }] = await db
    .select({ n: count() })
    .from(votes)
    .where(and(eq(votes.sessionId, sessionId), eq(votes.songId, songId)));
  return { ok: true, voted: on, count: n };
}
