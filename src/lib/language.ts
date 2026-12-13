// Song language: values, labels for the UI, and detection from the lyrics text.
// Detection is a plain text check (no LLM call, no tokens): the lyrics script runs it
// on the lyrics it is about to save, whether they came from LRCLIB or from the LLM.
// No imports: the public song list (client side) and drizzle-kit both load this file.

export const SONG_LANGUAGES = ["uk", "en", "other"] as const;

export type SongLanguage = (typeof SONG_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SongLanguage, string> = {
  uk: "Ukrainian",
  en: "English",
  other: "Other",
};

export function isSongLanguage(value: unknown): value is SongLanguage {
  return typeof value === "string" && (SONG_LANGUAGES as readonly string[]).includes(value);
}

// Letters only Ukrainian uses / only Russian (and Belarusian) uses.
const UK_LETTERS = /[іїєґ]/g;
const RU_LETTERS = /[ыэъё]/g;

// Very common English words. In English lyrics they make up a large share of all words;
// in German, Polish, Spanish etc. written in Latin letters they are rare.
const EN_WORDS = new Set(
  ("the a an and or but i you he she it we they me my your our his her its them us " +
    "is are was were be been am do don't does did not no to of in on at for with from by up down out " +
    "all so if when what that this there here now just can can't will won't i'm it's you're " +
    "love know like go get got let oh yeah baby time night day heart way never ever").split(" "),
);

/** Fewer letters than this: too little text to tell. */
const MIN_LETTERS = 40;

/**
 * Language of a lyrics text: "uk", "en" or "other". null when the text is too short to tell.
 * Mixed songs count as the language most of the text is in.
 */
export function detectLanguage(text: string): SongLanguage | null {
  const lower = text.toLowerCase();
  const cyrillic = lower.match(/\p{Script=Cyrillic}/gu)?.length ?? 0;
  const latin = lower.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (cyrillic + latin < MIN_LETTERS) return null;

  if (cyrillic >= latin) {
    const uk = lower.match(UK_LETTERS)?.length ?? 0;
    const ru = lower.match(RU_LETTERS)?.length ?? 0;
    // Ukrainian text has і/ї/є on almost every line; a few ы/э can come from a quoted word.
    return uk > 0 && uk >= ru * 3 ? "uk" : "other";
  }

  const words = lower.match(/[\p{Script=Latin}']+/gu) ?? [];
  // Letters with diacritics (ä, ñ, ł, é …) point to another Latin-script language.
  const accented = lower.match(/[^\x00-\x7f]/gu)?.filter((c) => /\p{Script=Latin}/u.test(c)).length ?? 0;
  if (accented / latin > 0.02) return "other";
  const english = words.filter((w) => EN_WORDS.has(w.replace(/’/g, "'"))).length;
  return words.length > 0 && english / words.length >= 0.2 ? "en" : "other";
}
