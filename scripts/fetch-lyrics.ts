// Lyrics fetch script. Run by hand on the laptop, never on Railway:
//
//   npm run lyrics:fetch                     # all `pending` songs
//   npm run lyrics:fetch -- --retry-failed   # also `error` and `not_found`
//   npm run lyrics:fetch -- --id 42          # one song, any status except `manual`
//   npm run lyrics:fetch -- --limit 10
//   npm run lyrics:fetch -- --dry-run --show # print results (and full text), write nothing
//   npm run lyrics:fetch -- --model <name>   # override LLM_MODEL for this run
//   npm run lyrics:fetch -- --languages-only # only fill in missing languages, fetch nothing
//
// Order per song: LRCLIB exact → LRCLIB search → LLM recall (needs_review) → not_found.
// LRCLIB text is formatted by the LLM (choruses → blockquotes); if the formatted text
// differs from the source by even one word, the unformatted text is saved instead.
// Each song is written on its own, so Ctrl-C is safe and a re-run continues.
//
// Language (Ukrainian / English / Other, for the filter on the public list) is detected
// from the saved lyrics text, without an LLM call. A language set in /admin is never
// overwritten. Every run also fills in the language of songs that already have lyrics
// but none set yet (e.g. songs added before the language column existed).

import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { parseArgs } from "node:util";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { type LyricsStatus, type Song, songs } from "../src/db/schema";
import { detectLanguage, LANGUAGE_LABELS } from "../src/lib/language";
import { lyricWords, normalizeLyrics, sameWords } from "../src/lib/lyrics/normalize";
import { findOnLrclib } from "./sources/lrclib";
import { Llm, llmConfigFromEnv } from "./sources/llm";
import { createStatus, type Step } from "./progress";

type Outcome =
  | { kind: "write"; status: Extract<LyricsStatus, "found" | "needs_review" | "not_found" | "error">; lyrics: string | null; source: string | null; note: string | null; detail: string }
  | { kind: "skip"; detail: string };

const { values: args } = parseArgs({
  options: {
    "retry-failed": { type: "boolean", default: false },
    id: { type: "string" },
    limit: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    show: { type: "boolean", default: false },
    model: { type: "string" },
    "languages-only": { type: "boolean", default: false },
  },
  strict: true,
});

function errMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/\s+/g, " ").slice(0, 500);
}

async function processSong(song: Song, llm: Llm | null, step: Step): Promise<Outcome> {
  const hit = await findOnLrclib(song.artist, song.title, step);

  if (hit) {
    const raw = hit.lyrics.replace(/\r\n?/g, "\n");
    const plain = normalizeLyrics(raw, song);
    if (!llm) {
      return { kind: "write", status: "found", lyrics: plain, source: "lrclib", note: null, detail: `lrclib ${hit.how}, unformatted (no LLM)` };
    }
    try {
      const formatted = normalizeLyrics(await llm.formatLyrics(raw, step), song);
      if (sameWords(formatted, plain)) {
        const chorus = /^> /m.test(formatted) ? "chorus marked" : "no chorus found";
        return { kind: "write", status: "found", lyrics: formatted, source: "lrclib", note: null, detail: `lrclib ${hit.how}, formatted, ${chorus}` };
      }
      return {
        kind: "write", status: "found", lyrics: plain, source: "lrclib",
        note: "Formatting skipped: the LLM changed words, saved the LRCLIB text unformatted.",
        detail: `lrclib ${hit.how}, formatting REJECTED (LLM changed words; ${lyricWords(plain).length} words in source, ${lyricWords(formatted).length} in output)`,
      };
    } catch (err) {
      return {
        kind: "write", status: "found", lyrics: plain, source: "lrclib",
        note: `Formatting failed, saved unformatted: ${errMessage(err)}`,
        detail: `lrclib ${hit.how}, formatting failed`,
      };
    }
  }

  if (!llm) return { kind: "skip", detail: "not on LRCLIB; LLM not configured, left as is" };

  const recalled = await llm.recallLyrics(song.artist, song.title, step);
  if (!recalled) {
    return { kind: "write", status: "not_found", lyrics: null, source: null, note: null, detail: "not on LRCLIB, LLM does not know it" };
  }
  const lyrics = normalizeLyrics(recalled, song);
  return {
    kind: "write", status: "needs_review", lyrics, source: `llm:${llm.config.fallbackModel}`, note: null,
    detail: `LLM recall (${llm.config.fallbackModel}) — CHECK IN /admin`,
  };
}

async function main() {
  const url = process.env.DATABASE_URL_DIRECT;
  if (!url) throw new Error("DATABASE_URL_DIRECT is not set (see .env.example)");
  const client = postgres(url, { max: 1 });
  const db = drizzle(client, { schema });

  const dryRun = args["dry-run"];
  const llmConfig = llmConfigFromEnv(args.model);
  const llm = llmConfig ? new Llm(llmConfig) : null;

  try {
    await fillMissingLanguages(db, dryRun);
    if (args["languages-only"]) return;

    let todo: Song[];
    if (args.id) {
      const id = Number(args.id);
      const [song] = await db.select().from(songs).where(eq(songs.id, id));
      if (!song) throw new Error(`No song with id ${args.id}`);
      if (song.lyricsStatus === "manual") {
        console.log(`#${id} ${song.artist} — ${song.title} is "manual"; the script never touches manual lyrics.`);
        return;
      }
      todo = [song];
    } else {
      const statuses: LyricsStatus[] = args["retry-failed"] ? ["pending", "error", "not_found"] : ["pending"];
      const limit = args.limit ? Number(args.limit) : undefined;
      if (limit !== undefined && (!Number.isInteger(limit) || limit <= 0)) throw new Error("--limit must be a positive integer");
      const q = db.select().from(songs).where(inArray(songs.lyricsStatus, statuses)).orderBy(asc(songs.createdAt), asc(songs.id));
      todo = limit ? await q.limit(limit) : await q;
    }

    console.log(
      `${todo.length} song(s) to process${dryRun ? " — DRY RUN, nothing is written" : ""}. ` +
        (llm
          ? `LLM: ${llm.config.model}${llm.config.fallbackModel !== llm.config.model ? `, fallback ${llm.config.fallbackModel}` : ""}`
          : "LLM: not configured (LRCLIB only, no formatting, no fallback)"),
    );

    const counts: Record<string, number> = {};
    let n = 0;
    for (const song of todo) {
      n++;
      console.log(`[${n}/${todo.length}] #${song.id} ${song.artist} — ${song.title}`);
      const status = createStatus();
      let outcome: Outcome;
      try {
        outcome = await processSong(song, llm, status.step);
      } catch (err) {
        outcome = { kind: "write", status: "error", lyrics: null, source: null, note: errMessage(err), detail: `ERROR: ${errMessage(err)}` };
      }

      status.clear();
      for (const c of llm?.takeCalls() ?? []) {
        const flag = c.finish === "length" ? "  ← CUT OFF (loop)" : c.finish === "stop" ? "" : `  (finish: ${c.finish})`;
        console.log(`    · ${c.what} (${c.model}): ${c.prompt} in, ${c.completion} out${flag}`);
      }

      const key = outcome.kind === "skip" ? "skipped" : outcome.status;
      counts[key] = (counts[key] ?? 0) + 1;
      // Only when no language is set yet; the SQL below re-checks that at write time.
      const detected = outcome.kind === "write" && outcome.lyrics && !song.language ? detectLanguage(outcome.lyrics) : null;
      console.log(`    → ${key}: ${outcome.detail}${detected ? `, language ${LANGUAGE_LABELS[detected]}` : ""}`);

      if (outcome.kind === "write" && outcome.lyrics) {
        const lines = outcome.lyrics.split("\n");
        if (args.show) console.log(lines.map((l) => `      | ${l}`).join("\n"));
        else if (dryRun) console.log(lines.slice(0, 4).map((l) => `      | ${l}`).join("\n") + `\n      | … (${lines.length} lines)`);
      }

      if (dryRun || outcome.kind === "skip") continue;

      // Write only if the song is still in the status we read: an edit made in /admin
      // while the script was running (→ manual) is never overwritten.
      const isError = outcome.status === "error";
      status.step("saving");
      const updated = await db
        .update(songs)
        .set({
          lyricsStatus: outcome.status,
          fetchAttempts: sql`${songs.fetchAttempts} + 1`,
          lastError: outcome.note,
          ...(isError ? {} : { lyricsMd: outcome.lyrics, lyricsSource: outcome.source }),
          ...(detected ? { language: sql`coalesce(${songs.language}, ${detected}::song_language)` } : {}),
        })
        .where(and(eq(songs.id, song.id), eq(songs.lyricsStatus, song.lyricsStatus)))
        .returning({ id: songs.id });
      status.clear();
      if (updated.length === 0) console.log("    ! not saved: the song changed in /admin meanwhile");
    }

    console.log("\nSummary:", Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ") || "nothing to do");
    if (llm) {
      const cut = llm.usage.truncated ? `, ${llm.usage.truncated} reply(ies) cut off at the token cap` : "";
      console.log(`LLM tokens: ${llm.usage.prompt} in, ${llm.usage.completion} out${cut}`);
    }
  } finally {
    await client.end();
  }
}

/** Songs with lyrics but no language yet: detect it from the text. No network, no LLM. */
async function fillMissingLanguages(db: ReturnType<typeof drizzle<typeof schema>>, dryRun: boolean) {
  const rows = await db
    .select({ id: songs.id, artist: songs.artist, title: songs.title, lyricsMd: songs.lyricsMd })
    .from(songs)
    .where(and(isNull(songs.language), isNotNull(songs.lyricsMd)));
  if (rows.length === 0) return;

  const counts: Record<string, number> = {};
  for (const row of rows) {
    const language = detectLanguage(row.lyricsMd ?? "");
    const label = language ? LANGUAGE_LABELS[language] : "unknown (too short)";
    counts[label] = (counts[label] ?? 0) + 1;
    console.log(`  #${row.id} ${row.artist} — ${row.title}: ${label}`);
    if (!language || dryRun) continue;
    await db
      .update(songs)
      .set({ language })
      .where(and(eq(songs.id, row.id), isNull(songs.language)));
  }
  const summary = Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ");
  console.log(`Language ${dryRun ? "would be set" : "set"} for ${rows.length} song(s) that already had lyrics: ${summary}\n`);
}

main().catch((err) => {
  console.error(errMessage(err));
  process.exit(1);
});
