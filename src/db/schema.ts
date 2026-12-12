import { sql } from "drizzle-orm";
import {
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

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

export const songs = pgTable(
  "songs",
  {
    id: serial("id").primaryKey(),
    artist: text("artist").notNull(),
    title: text("title").notNull(),
    lyricsMd: text("lyrics_md"),
    lyricsStatus: lyricsStatus("lyrics_status").notNull().default("pending"),
    lyricsSource: text("lyrics_source"), // lrclib | llm:<model> | manual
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
