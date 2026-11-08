import iconMap from "./word-gloss-icon-map.json" with { type: "json" };
import { foldLatin, lemmaFromKey } from "./latin-key.ts";

export type WordGlossIconMap = {
  /** English (or alternate) SVG basename for a Latin lemma (covers homographs). */
  byLemma?: Record<string, string>;
  /** Per `entry_key` override when lemma mapping is not enough. */
  byEntryKey?: Record<string, string>;
};

const map = iconMap as WordGlossIconMap;

function foldedEntryKey(wordKey: string): string {
  return foldLatin(wordKey);
}

/**
 * SVG basename (no `.svg`) for a dictionary `entry_key`, or null if unmapped.
 * Resolution: explicit entry → lemma alias → lemma-as-slug → full key as slug.
 */
export function svgSlugForWordKey(
  wordKey: string,
  availableSlugs: ReadonlySet<string>,
): string | null {
  const folded = foldedEntryKey(wordKey);
  const lemma = lemmaFromKey(wordKey);

  const candidates: string[] = [];
  const fromEntry = map.byEntryKey?.[folded];
  if (fromEntry) candidates.push(fromEntry);
  const fromLemma = map.byLemma?.[lemma];
  if (fromLemma) candidates.push(fromLemma);
  candidates.push(lemma, folded);

  for (const slug of candidates) {
    if (availableSlugs.has(slug)) return slug;
  }
  return null;
}
