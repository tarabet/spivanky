"use server";

// Admin actions for singing sessions. Same password check as the song actions
// (src/app/admin/actions.ts): every action checks it itself. Input is always validated.

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { sessions, votes } from "@/db/schema";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { formatSessionDate } from "@/lib/sessionFormat";
import { todayInBerlin } from "@/lib/sessions";

export type SessionFormState = {
  ok: boolean;
  message: string;
  link?: { href: string; label: string };
} | null;

const MAX_TITLE = 100;
const MAX_NOTES = 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function requireAdmin(): Promise<void> {
  if (!isAdminAuthorized((await headers()).get("authorization"))) throw new Error("Not authorized");
}

function parseId(id: unknown): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new Error("Invalid session id");
  return n;
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

/** "YYYY-MM-DD" that is a real calendar day, or null. */
function parseDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : null;
}

type Fields = { date: string; title: string | null; notes: string | null };

function readFields(formData: FormData): Fields | string {
  const date = parseDate(text(formData.get("date")));
  if (!date) return "Choose a valid date.";
  const title = text(formData.get("title")).replace(/\s+/g, " ");
  const notes = text(formData.get("notes"));
  if (title.length > MAX_TITLE) return `Keep the title under ${MAX_TITLE} characters.`;
  if (notes.length > MAX_NOTES) return `Keep the notes under ${MAX_NOTES} characters.`;
  return { date, title: title || null, notes: notes || null };
}

async function dateTaken(date: string, exceptId?: number): Promise<boolean> {
  const [row] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(exceptId ? and(eq(sessions.date, date), ne(sessions.id, exceptId)) : eq(sessions.date, date));
  return Boolean(row);
}

function isUniqueViolation(err: unknown): boolean {
  for (let e: unknown = err; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: unknown }).code === "23505") return true;
  }
  return false;
}

function pastNote(date: string): string {
  return date < todayInBerlin() ? " This date has passed, so no one can vote for it." : "";
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

export async function createSession(_prev: SessionFormState, formData: FormData): Promise<SessionFormState> {
  await requireAdmin();
  const fields = readFields(formData);
  if (typeof fields === "string") return { ok: false, message: fields };
  const taken = `A session on ${formatSessionDate(fields.date)} already exists.`;
  if (await dateTaken(fields.date)) return { ok: false, message: taken };

  let id: number;
  try {
    [{ id }] = await db.insert(sessions).values(fields).returning({ id: sessions.id });
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, message: taken };
    console.error("createSession failed", err);
    return { ok: false, message: "Could not save the session. Try again." };
  }
  revalidateAll();
  return {
    ok: true,
    message: `Created the session on ${formatSessionDate(fields.date)}.${pastNote(fields.date)}`,
    link: { href: `/sessions/${id}`, label: "Open voting page →" },
  };
}

export async function updateSession(id: number, _prev: SessionFormState, formData: FormData): Promise<SessionFormState> {
  await requireAdmin();
  const sessionId = parseId(id);
  const fields = readFields(formData);
  if (typeof fields === "string") return { ok: false, message: fields };
  const taken = `Another session on ${formatSessionDate(fields.date)} already exists.`;
  if (await dateTaken(fields.date, sessionId)) return { ok: false, message: taken };

  try {
    const updated = await db.update(sessions).set(fields).where(eq(sessions.id, sessionId)).returning({ id: sessions.id });
    if (updated.length === 0) return { ok: false, message: "This session no longer exists." };
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, message: taken };
    console.error("updateSession failed", err);
    return { ok: false, message: "Could not save. Try again." };
  }
  revalidateAll();
  return { ok: true, message: `Saved.${pastNote(fields.date)}` };
}

export async function setVotingClosed(id: number, closed: boolean) {
  await requireAdmin();
  await db
    .update(sessions)
    .set({ votingClosed: closed === true })
    .where(eq(sessions.id, parseId(id)));
  revalidateAll();
}

export async function deleteSession(id: number) {
  await requireAdmin();
  await db.delete(sessions).where(eq(sessions.id, parseId(id))); // votes go with it (cascade)
  revalidateAll();
  redirect("/admin/sessions");
}

/** Remove every vote one device made in one session (spam cleanup). */
export async function deleteDeviceVotes(sessionId: number, clientId: string) {
  await requireAdmin();
  if (typeof clientId !== "string" || !UUID_RE.test(clientId)) throw new Error("Invalid device id");
  await db.delete(votes).where(and(eq(votes.sessionId, parseId(sessionId)), eq(votes.clientId, clientId)));
  revalidateAll();
}
