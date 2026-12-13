// LRCLIB (https://lrclib.net): free lyrics database, public JSON API, no key.
// Decision: vault note 0003-lyrics-source-lrclib-then-llm.

import type { Step } from "../progress";
import { foldName, matchKeyArtist, matchKeyTitle } from "../../src/lib/lyrics/normalize";

const BASE = "https://lrclib.net/api";
// LRCLIB asks clients to identify themselves. App name + repo only, no personal data.
const USER_AGENT = "spivanky/0.1 (+https://github.com/tarabet/spivanky)";
const TIMEOUT_MS = 15_000;
const ATTEMPTS = 3;

type LrclibTrack = {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string | null;
  duration: number | null;
  instrumental: boolean;
  plainLyrics: string | null;
};

export type LrclibHit = { lyrics: string; trackId: number; how: "exact" | "search"; matched: string };

async function getJson<T>(url: string, what: string, step: Step): Promise<T | null> {
  for (let attempt = 1; ; attempt++) {
    step(attempt === 1 ? what : `${what}, attempt ${attempt}/${ATTEMPTS}`);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 404) return null;
      if (res.status >= 500 && attempt < ATTEMPTS) throw new Error(`LRCLIB HTTP ${res.status}`);
      if (!res.ok) throw new Error(`LRCLIB HTTP ${res.status} for ${new URL(url).pathname}`);
      return (await res.json()) as T;
    } catch (err) {
      if (attempt >= ATTEMPTS) throw err;
      step(`${what} failed (${err instanceof Error ? err.message : String(err)}), retrying`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

function usable(t: LrclibTrack | null): t is LrclibTrack & { plainLyrics: string } {
  return !!t && !t.instrumental && !!t.plainLyrics?.trim();
}

function matches(t: LrclibTrack, artist: string, title: string): boolean {
  const a = matchKeyArtist(artist);
  const ta = matchKeyArtist(t.artistName);
  const artistOk = a === ta || (a.length >= 3 && ta.includes(a)) || (ta.length >= 3 && a.includes(ta));
  return artistOk && matchKeyTitle(t.trackName) === matchKeyTitle(title);
}

/** Find plain lyrics: exact lookup first, then search with normalised artist + title matching. */
export async function findOnLrclib(artist: string, title: string, step: Step = () => {}): Promise<LrclibHit | null> {
  const exact = await getJson<LrclibTrack>(
    `${BASE}/get?${new URLSearchParams({ artist_name: artist, track_name: title })}`,
    "LRCLIB exact lookup",
    step,
  );
  if (usable(exact) && matches(exact, artist, title)) {
    return { lyrics: exact.plainLyrics, trackId: exact.id, how: "exact", matched: `${exact.artistName} — ${exact.trackName}` };
  }

  const results =
    (await getJson<LrclibTrack[]>(
      `${BASE}/search?${new URLSearchParams({ q: `${artist} ${title}` })}`,
      "LRCLIB search",
      step,
    )) ?? [];
  const candidates = results.filter((t) => usable(t) && matches(t, artist, title)) as (LrclibTrack & {
    plainLyrics: string;
  })[];
  if (candidates.length === 0) return null;

  // The same song often appears on several albums/compilations. Prefer the lyrics text
  // most uploads agree on (by word content), then the longest one.
  const key = (s: string) => foldName(s);
  const votes = new Map<string, number>();
  for (const c of candidates) votes.set(key(c.plainLyrics), (votes.get(key(c.plainLyrics)) ?? 0) + 1);
  candidates.sort(
    (x, y) =>
      (votes.get(key(y.plainLyrics)) ?? 0) - (votes.get(key(x.plainLyrics)) ?? 0) ||
      y.plainLyrics.length - x.plainLyrics.length,
  );
  const best = candidates[0];
  return { lyrics: best.plainLyrics, trackId: best.id, how: "search", matched: `${best.artistName} — ${best.trackName}` };
}
