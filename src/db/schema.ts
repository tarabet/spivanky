import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
// Relative import: drizzle-kit loads this file without the "@/" path alias.
import { SONG_LANGUAGES } from "../lib/language";

export { SONG_LANGUAGES, type SongLanguage } from "../lib/language";

// Song status. The status doubles as the "already fetched" flag: the lyrics
// script only picks up `pending` songs by default.
export const LYRICS_STATUSES = [
  "pending", // waiting for the lyrics script
  "found", // from LRCLIB, trusted
  "needs_review", // from the LLM, may be wrong
  "not_found", // no source had it, paste by hand
  "error", // technical failure, see last_error
  "manual", // typed/edited by me, the script never touches it
] as const;

export type LyricsStatus = (typeof LYRICS_STATUSES)[number];

// Statuses whose lyrics are shown on the public list.
export const PUBLIC_STATUSES = ["found", "needs_review", "manual"] as const satisfies readonly LyricsStatus[];

export const lyricsStatus = pgEnum("lyrics_status", LYRICS_STATUSES);

// Song language, for the filter on the public list. null = not known yet: the lyrics
// script detects it from the lyrics; in /admin it can be set by hand.
export const songLanguage = pgEnum("song_language", SONG_LANGUAGES);

export const songs = pgTable(
  "songs",
  {
    id: serial("id").primaryKey(),
    artist: text("artist").notNull(),
    title: text("title").notNull(),
    lyricsMd: text("lyrics_md"),
    lyricsStatus: lyricsStatus("lyrics_status").notNull().default("pending"),
    lyricsSource: text("lyrics_source"), // lrclib | llm:<model> | manual
    language: songLanguage("language"), // null until detected or set in /admin
    fetchAttempts: integer("fetch_attempts").notNull().default(0),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    // Same song cannot be added twice, ignoring case.
    uniqueIndex("songs_artist_title_unique").on(sql`lower(${t.artist})`, sql`lower(${t.title})`),
  ],
);

export type Song = typeof songs.$inferSelect;

// A singing session ("співи") on one day. Voting for it is open until the end of that day
// (Europe/Berlin), unless the admin closes it earlier.
export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  // "YYYY-MM-DD" as a plain string: no timezone can shift it to the day before.
  date: date("date", { mode: "string" }).notNull().unique(),
  title: text("title"), // e.g. "Різдвяні співи"; the page falls back to the date
  notes: text("notes"), // place, time…
  votingClosed: boolean("voting_closed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

// One row per device per song per session. No login: client_id is a random UUID kept in
// the browser's localStorage.
export const votes = pgTable(
  "votes",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    // Cascade: deleting a song deletes its votes. To keep them, merge the song instead.
    songId: integer("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One vote per device per song per session; also serves per-session counts.
    uniqueIndex("votes_session_song_client_unique").on(t.sessionId, t.songId, t.clientId),
    // Per-song stats, and fast cascades/merges when a song is deleted.
    index("votes_song_idx").on(t.songId),
  ],
);

export type Vote = typeof votes.$inferSelect;
