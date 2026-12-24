import { lookupCuratedByKey, type CuratedLookupResult } from "../apps/api/src/dictionary/curated-lookup.ts";
import {
  GLOSS_TIER_BOUNDARY_LOWER,
  GLOSS_TIER_BOUNDARY_RANK1,
  searchEnglishGlosses,
} from "../apps/api/src/dictionary/english-gloss.ts";
import { normalizeSearch } from "../apps/api/src/dictionary/latin.ts";
import { findInflectedFormMatches } from "../apps/api/src/dictionary/search.ts";

/** Rows shown for one search string. */
export const RESULT_LIMIT = 10;

type CuratedWord = NonNullable<CuratedLookupResult["word"]>;

export type LookupRow = Pick<CuratedWord, "key" | "headword" | "principal" | "partOfSpeech" | "gender"> & {
  /** Which side of the dictionary the search string matched. */
  matched: "Latin" | "English";
  definitions: string[];
};

export type LookupAnswer = { query: string; total: number; rows: LookupRow[] };

/** Keys of the entries with an English definition that has the phrase as a whole word, best first. */
function englishKeys(query: string, isLatin: boolean): string[] {
  // Definitions are filed without the article or the "to" of an infinitive: "to run" is "run".
  const phrase = query.replace(/^(?:to|an?|the)\s+(?=\S)/i, "");
  const search = (maxTier: number) =>
    searchEnglishGlosses(phrase, { maxTier, lexicon: !isLatin }).matches.map((match) => match.key);
  const inMainSense = search(GLOSS_TIER_BOUNDARY_RANK1);
  // Later definitions quote Latin and mention words in passing, so they only count when nothing
  // else was found.
  return inMainSense.length > 0 || isLatin ? inMainSense : search(GLOSS_TIER_BOUNDARY_LOWER);
}

/**
 * Entries with curated definitions for one search string, Latin or English. A Latin word may be
 * inflected (agricolae, amaverunt, videre). A string that is a word in both languages (dare)
 * lists its Latin reading first.
 */
export function lookup(rawQuery: string): LookupAnswer {
  const query = rawQuery.trim();
  const form = normalizeSearch(query);
  // Entries without a curated gloss are not results: this searches the curated definitions.
  const latin = form ? findInflectedFormMatches(form).filter((match) => match.gloss) : [];

  const sources = new Map<string, LookupRow["matched"]>();
  for (const { key } of latin) sources.set(key, "Latin");
  for (const key of englishKeys(query, latin.length > 0)) if (!sources.has(key)) sources.set(key, "English");

  const rows = [...sources].flatMap(([key, matched]): LookupRow[] => {
    const word = lookupCuratedByKey(key);
    if (!word) return [];
    const { headword, principal, partOfSpeech, gender } = word;
    const definitions = word.definitions.map((definition) => definition.text);
    return [{ key, headword, principal, partOfSpeech, gender, matched, definitions }];
  });
  return { query, total: rows.length, rows: rows.slice(0, RESULT_LIMIT) };
}
