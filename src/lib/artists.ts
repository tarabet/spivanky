// Artist-name matching for the admin "Add a song" form: suggestions while typing (in the
// browser, over the full artist list) and the same-artist check when saving (on the server).
// Goal: one spelling per artist. No imports beyond pure helpers: runs on both sides.

import { foldName } from "./lyrics/normalize";

export type ArtistOption = { name: string; songs: number };

/** Comparison key: lowercase, no accents/apostrophes/punctuation, no leading "the". */
export function artistKey(name: string): string {
  return foldName(name).replace(/^the /, "");
}

/** Edit distance (insert/delete/replace), stops early once it exceeds `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Typos allowed for a key of this length: none for short names. */
function typoBudget(key: string): number {
  return key.length >= 8 ? 2 : key.length >= 4 ? 1 : 0;
}

/** The typed text is a typo or two away from the start of the name (a letter may be missing or extra). */
function closeToPrefix(q: string, key: string): boolean {
  const budget = typoBudget(q);
  if (budget === 0) return false;
  for (let len = q.length - 1; len <= q.length + 1; len++) {
    if (distance(q, key.slice(0, len), budget) <= budget) return true;
  }
  return false;
}

/**
 * Suggestions for what is typed so far, best first: name starts with it, then a word
 * starts with it, then contains it (3+ letters), then a close spelling (one or two letters
 * off, 4+ letters). Case, accents and "The" are ignored: "meta" finds "Metallica".
 */
export function suggestArtists(query: string, options: ArtistOption[], limit = 8): ArtistOption[] {
  const q = artistKey(query);
  if (!q) return [];
  const ranked: { option: ArtistOption; rank: number }[] = [];
  for (const option of options) {
    const key = artistKey(option.name);
    let rank: number;
    if (key.startsWith(q)) rank = 0;
    else if (key.split(" ").some((w) => w.startsWith(q))) rank = 1;
    else if (q.length >= 3 && key.includes(q)) rank = 2; // 1–2 letters inside a name: too noisy
    else if (closeToPrefix(q, key)) rank = 3;
    else continue;
    ranked.push({ option, rank });
  }
  return ranked
    .sort((a, b) => a.rank - b.rank || b.option.songs - a.option.songs || a.option.name.localeCompare(b.option.name))
    .slice(0, limit)
    .map((r) => r.option);
}

/**
 * How two artist names relate:
 * - exact: the same artist written differently (case, accents, "The")
 * - similar: probably the same artist (a typo away, or one name extends the other, like
 *   "Народна" / "Народна пісня")
 */
export function artistRelation(a: string, b: string): "exact" | "similar" | null {
  const ka = artistKey(a);
  const kb = artistKey(b);
  if (!ka || !kb) return null;
  if (ka === kb) return "exact";
  if (kb.startsWith(`${ka} `) || ka.startsWith(`${kb} `)) return "similar";
  const budget = typoBudget(ka.length < kb.length ? ka : kb);
  return budget > 0 && distance(ka, kb, budget) <= budget ? "similar" : null;
}

/**
 * A new artist name against the existing ones: `exact` → use the existing spelling,
 * `similar` → ask before saving.
 */
export function matchArtist(name: string, existing: string[]): { exact?: string; similar?: string } {
  let similar: string | undefined;
  for (const other of existing) {
    const relation = artistRelation(name, other);
    if (relation === "exact") return { exact: other };
    if (relation === "similar") similar ??= other;
  }
  return similar ? { similar } : {};
}

/** Pairs of existing artists that are probably the same one, for the "fix artist names" list. */
export function likelyDuplicates(artists: ArtistOption[]): [ArtistOption, ArtistOption][] {
  const pairs: [ArtistOption, ArtistOption][] = [];
  for (let i = 0; i < artists.length; i++) {
    for (let j = i + 1; j < artists.length; j++) {
      if (artistRelation(artists[i].name, artists[j].name)) {
        // The artist with fewer songs first: usually the one to rename.
        pairs.push(artists[i].songs <= artists[j].songs ? [artists[i], artists[j]] : [artists[j], artists[i]]);
      }
    }
  }
  return pairs;
}
