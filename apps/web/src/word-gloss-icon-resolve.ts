import iconMap from "./word-gloss-icon-map.json" with { type: "json" };
import { foldLatin, iconLemmaFromKey, lemmaFromKey } from "./latin-key.ts";

export type WordGlossIconMap = {
  /** English (or alternate) SVG basename for a Latin lemma (covers homographs). */
  byLemma?: Record<string, string>;
  /**
   * Per `entry_key` override when lemma mapping is not enough. `null` means no icon, for a namesake
   * that another rule would catch (the surname Aquila, or transeo, "cross").
   */
  byEntryKey?: Record<string, string | null>;
  /**
   * English gloss tokens/phrases per SVG slug. Many dictionary rows can share one icon
   * when the rank-1 gloss matches loosely (e.g. soldier → legionary).
   */
  slugKeywords?: Record<string, string[]>;
  /**
   * Gloss words that only look like a keyword plus a suffix (crowd is not crow + d, mistress is
   * not mist + ress). They still match a keyword exactly, but never by the prefix rule.
   */
  noPrefixGlossTokens?: string[];
};

const map = iconMap as WordGlossIconMap;

const NO_PREFIX_GLOSS_TOKENS = new Set(map.noPrefixGlossTokens ?? []);

const PANTHEON_PREFIX = "pantheon/";

function foldedEntryKey(wordKey: string): string {
  return foldLatin(wordKey);
}

function mapLemmaKeys(wordKey: string): string[] {
  const iconLemma = iconLemmaFromKey(wordKey);
  const searchLemma = lemmaFromKey(wordKey);
  return iconLemma === searchLemma ? [iconLemma] : [iconLemma, searchLemma];
}

function normalizeGloss(gloss: string): string {
  return gloss
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function glossTokens(gloss: string): string[] {
  return normalizeGloss(gloss).split(/\s+/).filter(Boolean);
}

/**
 * Higher score = better match. Zero means no match.
 * Single-word keywords: exact token, or a gloss token that starts with a keyword of 4+ letters
 * (soldier → soldiers). A short gloss token is never stretched to fit a longer keyword: that
 * gave "sold" the soldier, "infant" the infantry, "flow" the flower and "come" the comedy masks.
 * Tokens listed in `noPrefixGlossTokens` never use the prefix rule.
 * Multi-word keywords: substring in normalized gloss.
 */
export function glossKeywordMatchScore(gloss: string, keyword: string): number {
  const kw = keyword.toLowerCase().trim();
  if (!kw) return 0;
  const norm = normalizeGloss(gloss);
  if (!norm) return 0;

  if (kw.includes(" ")) {
    return norm.includes(kw) ? kw.length : 0;
  }

  for (const token of glossTokens(gloss)) {
    if (token === kw) return kw.length + 2;
    if (token.startsWith(kw) && kw.length >= 4 && !NO_PREFIX_GLOSS_TOKENS.has(token)) return kw.length;
  }
  return 0;
}

function slugFromGlossKeywords(gloss: string | null | undefined, availableSlugs: ReadonlySet<string>): string | null {
  const entries = map.slugKeywords;
  if (!gloss?.trim() || !entries) return null;

  let best: { slug: string; score: number } | null = null;
  for (const [slug, keywords] of Object.entries(entries)) {
    if (!availableSlugs.has(slug)) continue;
    for (const keyword of keywords) {
      const score = glossKeywordMatchScore(gloss, keyword);
      if (score > 0 && (!best || score > best.score)) {
        best = { slug, score };
      }
    }
  }
  return best?.slug ?? null;
}

/**
 * SVG basename (no `.svg`) for a dictionary `entry_key`, or null if unmapped.
 * Resolution: explicit entry (null: none) → lemma alias → gloss keywords → pantheon/{lemma} → root lemma slug → full key.
 */
export function svgSlugForWordKey(
  wordKey: string,
  availableSlugs: ReadonlySet<string>,
  gloss?: string | null,
): string | null {
  const folded = foldedEntryKey(wordKey);
  const iconLemma = iconLemmaFromKey(wordKey);
  const lemmaKeys = mapLemmaKeys(wordKey);

  const candidates: string[] = [];

  if (map.byEntryKey?.[folded] === null) return null;
  const fromEntry = map.byEntryKey?.[folded] ?? map.byEntryKey?.[iconLemma];
  if (fromEntry) candidates.push(fromEntry);

  for (const lemma of lemmaKeys) {
    const fromLemma = map.byLemma?.[lemma];
    if (fromLemma) candidates.push(fromLemma);
  }

  const fromGloss = slugFromGlossKeywords(gloss, availableSlugs);
  if (fromGloss) candidates.push(fromGloss);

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
