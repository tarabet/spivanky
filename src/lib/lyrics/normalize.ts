// Lyrics text helpers shared by the lyrics script (and usable in the admin).
// Format reference: vault note "Spivanky — Lyrics Format".

/** Lowercase, strip accents, unify apostrophes/ё, punctuation → spaces. For fuzzy name matching. */
export function foldName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ё/g, "е")
    .replace(/[ʼ'’`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Artist name for matching: drops "feat. X", "ft. X", "& X"-style guests. */
export function matchKeyArtist(artist: string): string {
  return foldName(artist.replace(/\s+(feat\.?|ft\.?|featuring)\s.*$/i, ""));
}

/** Title for matching: drops "(Live)", "[Remastered 2011]", "- 2011 Remaster", "feat." parts. */
export function matchKeyTitle(title: string): string {
  return foldName(
    title
      .replace(/\s*[([].*?[)\]]/g, "")
      .replace(/\s+-\s+.*\b(remaster(ed)?|live|version|edit|mix|mono|stereo|acoustic)\b.*$/i, "")
      .replace(/\s+(feat\.?|ft\.?|featuring)\s.*$/i, ""),
  );
}

const SECTION_MARKER = /^\s*[[(](?:[^\])]*?)(verse|chorus|pre-?chorus|bridge|intro|outro|hook|refrain|instrumental|solo|куплет|приспів|припев|програш|бридж|кода|\d+)(?:[^\])]*)[\])]\s*:?\s*$/i;
const REPEAT_MARKER = /\s*[([]?\s*(?:x|х|×)\s?\d+\s*[)\]]?\s*$|\s*[([]\s*\d+\s*(?:x|х|×)\s*[)\]]\s*$/i;

/**
 * Cleanup applied to every lyrics text before saving:
 * CRLF → LF, trailing spaces, `[Verse 1]`/`[Chorus]` lines and `(x2)` markers removed,
 * a leading line repeating the artist or title removed, runs of blank lines → one.
 */
export function normalizeLyrics(text: string, song?: { artist: string; title: string }): string {
  let lines = text
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/g, ""));

  lines = lines
    .filter((l) => !SECTION_MARKER.test(l.replace(/^>\s?/, "")))
    .map((l) => l.replace(REPEAT_MARKER, ""));

  // Drop leading empty lines and a first line that just repeats artist/title.
  while (lines.length && !lines[0].trim()) lines.shift();
  if (song && lines.length) {
    const first = foldName(lines[0]);
    const candidates = [song.title, song.artist, `${song.artist} ${song.title}`, `${song.title} ${song.artist}`].map(foldName);
    if (first && candidates.includes(first)) lines.shift();
  }

  // Blank-line handling: inside a blockquote a bare ">" line is a stanza gap too.
  const out: string[] = [];
  for (const line of lines) {
    const blank = !line.trim() || /^>\s*$/.test(line);
    if (blank) {
      if (out.length && out[out.length - 1] !== "") out.push("");
    } else {
      out.push(line);
    }
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  return out.join("\n");
}

/**
 * The sung words of a lyrics text, in order: Markdown (blockquote markers, bold labels
 * on their own line, ** emphasis) and punctuation removed, lowercased.
 * Used to prove the LLM formatting step changed no words.
 */
export function lyricWords(text: string): string[] {
  const body = text
    .split("\n")
    .map((l) => l.replace(/^\s*>\s?/, ""))
    .filter((l) => !/^\s*\*\*[^*]+\*\*\s*:?\s*$/.test(l)) // label lines like **Приспів**
    .join("\n")
    .replace(/\*\*/g, "");
  return (
    body
      .toLowerCase()
      .normalize("NFC")
      .replace(/[ʼ'’`´]/g, "")
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** True if both texts contain exactly the same words in the same order. */
export function sameWords(a: string, b: string): boolean {
  const wa = lyricWords(a);
  const wb = lyricWords(b);
  return wa.length === wb.length && wa.every((w, i) => w === wb[i]);
}
