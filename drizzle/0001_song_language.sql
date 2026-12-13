CREATE TYPE "public"."song_language" AS ENUM('uk', 'en', 'other');--> statement-breakpoint
ALTER TABLE "songs" ADD COLUMN "language" "song_language";