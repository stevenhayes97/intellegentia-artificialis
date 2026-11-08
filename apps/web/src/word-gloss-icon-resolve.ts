import iconMap from "./word-gloss-icon-map.json" with { type: "json" };
import { foldLatin, iconLemmaFromKey, lemmaFromKey } from "./latin-key.ts";

export type WordGlossIconMap = {
  /** English (or alternate) SVG basename for a Latin lemma (covers homographs). */
  byLemma?: Record<string, string>;
  /** Per `entry_key` override when lemma mapping is not enough. */
  byEntryKey?: Record<string, string>;
};

const map = iconMap as WordGlossIconMap;

const PANTHEON_PREFIX = "pantheon/";

function foldedEntryKey(wordKey: string): string {
  return foldLatin(wordKey);
}

function mapLemmaKeys(wordKey: string): string[] {
  const iconLemma = iconLemmaFromKey(wordKey);
  const searchLemma = lemmaFromKey(wordKey);
  return iconLemma === searchLemma ? [iconLemma] : [iconLemma, searchLemma];
}

/**
 * SVG basename (no `.svg`) for a dictionary `entry_key`, or null if unmapped.
 * Resolution: explicit entry → lemma alias → pantheon/{lemma} → root lemma slug → full key.
 */
export function svgSlugForWordKey(
  wordKey: string,
  availableSlugs: ReadonlySet<string>,
): string | null {
  const folded = foldedEntryKey(wordKey);
  const iconLemma = iconLemmaFromKey(wordKey);
  const lemmaKeys = mapLemmaKeys(wordKey);

  const candidates: string[] = [];

  const fromEntry = map.byEntryKey?.[folded] ?? map.byEntryKey?.[iconLemma];
  if (fromEntry) candidates.push(fromEntry);

  for (const lemma of lemmaKeys) {
    const fromLemma = map.byLemma?.[lemma];
    if (fromLemma) candidates.push(fromLemma);
  }

  candidates.push(
    `${PANTHEON_PREFIX}${iconLemma}`,
    iconLemma,
    folded,
    iconLemmaFromKey(wordKey.replace(/[0-9]+$/, "")),
  );

  for (const slug of candidates) {
    if (availableSlugs.has(slug)) return slug;
  }
  return null;
}
