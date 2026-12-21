"use server";

// Public voting action. No accounts: the device is identified by the signed voter cookie
// (src/lib/voter.ts), never by anything the browser sends. Rules live in src/lib/sessions.ts.

import { castVote, type VoteResult } from "@/lib/sessions";
import { ensureVoterId } from "@/lib/voter";

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export async function setVote(sessionId: unknown, songId: unknown, on: unknown): Promise<VoteResult> {
  if (!isId(sessionId) || !isId(songId) || typeof on !== "boolean") {
    return { ok: false, message: "Invalid vote." };
  }
  try {
    return await castVote(sessionId, songId, await ensureVoterId(), on);
  } catch (err) {
    console.error("setVote failed", err);
    return { ok: false, message: "Could not save the vote. Try again." };
  }
}
