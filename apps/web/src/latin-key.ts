/** Strip macrons, breves, and case. Mirrors `apps/api/src/dictionary/latin.ts`. */
export function foldLatin(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\uFEFF\u00AD\u200B-\u200D\u2060\u2061-\u2064]/gu, "")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/j/g, "i");
}

/** `amicus2` shares a lemma with the unsuffixed headword. */
export function lemmaFromKey(key: string): string {
  return foldLatin(key)
    .replace(/[0-9]+$/, "")
    .replace(/-/g, "");
}

/**
 * Lemma for matching SVG file names (no J→I fold so `Juno` → `juno`, not `iuno`).
 * Dictionary search still uses {@link foldLatin}; pantheon icons use English/Latin spellings with J.
 */
export function iconLemmaFromKey(key: string): string {
  return key
    .normalize("NFKD")
    .replace(/[\uFEFF\u00AD\u200B-\u200D\u2060\u2061-\u2064]/gu, "")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[0-9]+$/, "")
    .replace(/-/g, "");
}
