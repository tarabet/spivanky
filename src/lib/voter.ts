// Device identity for voting. No accounts (decision 0001-no-auth-private-link): each device
// gets a random ID from the server, kept in an httpOnly cookie and signed with VOTER_SECRET,
// so a made-up or edited ID is never accepted. The browser never sends an ID itself.
//
// Limits, accepted: a private window, another browser or cleared cookies is a new voter.

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const VOTER_COOKIE = "spivanky_voter";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365 * 2; // 2 years
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function secret(): string {
  const value = process.env.VOTER_SECRET;
  if (!value || value.length < 32) {
    throw new Error("VOTER_SECRET is missing or shorter than 32 characters. See .env.example.");
  }
  return value;
}

function signature(id: string): string {
  return createHmac("sha256", secret()).update(id).digest("base64url");
}

/** Cookie value for a voter ID: "<uuid>.<signature>". */
export function signVoterId(id: string): string {
  return `${id}.${signature(id)}`;
}

/** The voter ID in a cookie value, or null if it is missing, malformed or not signed by us. */
export function verifyVoterCookie(value: string | undefined): string | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot < 0) return null;
  const id = value.slice(0, dot);
  if (!UUID_RE.test(id)) return null;
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(signature(id));
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
}

/** This device's verified voter ID, or null if it has not voted yet. Read-only: works in pages. */
export async function readVoterId(): Promise<string | null> {
  return verifyVoterCookie((await cookies()).get(VOTER_COOKIE)?.value);
}

/**
 * This device's voter ID; creates one and sets the cookie when there is no valid one.
 * Only in server actions (pages cannot set cookies).
 */
export async function ensureVoterId(): Promise<string> {
  const jar = await cookies();
  const existing = verifyVoterCookie(jar.get(VOTER_COOKIE)?.value);
  if (existing) return existing;
  const id = randomUUID();
  jar.set(VOTER_COOKIE, signVoterId(id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
  return id;
}
