CREATE TYPE "public"."lyrics_status" AS ENUM('pending', 'found', 'needs_review', 'not_found', 'error', 'manual');--> statement-breakpoint
CREATE TABLE "songs" (
	"id" serial PRIMARY KEY NOT NULL,
	"artist" text NOT NULL,
	"title" text NOT NULL,
	"lyrics_md" text,
	"lyrics_status" "lyrics_status" DEFAULT 'pending' NOT NULL,
	"lyrics_source" text,
	"fetch_attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "songs_artist_title_unique" ON "songs" USING btree (lower("artist"),lower("title"));