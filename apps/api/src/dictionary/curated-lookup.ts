import { dictionaryDb } from "./db.ts";
import { DEFAULT_LATIN_LETTERFORM, displayHeadword, type LatinLetterform } from "./latin.ts";
import { isEnglishStopword } from "./english-gloss.ts";
import { searchForms, type SearchFormsOptions, type SearchMode } from "./search.ts";
import type { WordSuggestion } from "./suggest.ts";
import { loadWordSummary, type WordDetail } from "./word.ts";

export const LOOKUP_MATCH_LIMIT = 10;

export type CuratedLookupOptions = {
  letterform?: LatinLetterform;
  mode?: SearchMode;
  contextLatin?: string;
};

type WordGrammar = Pick<
  WordDetail["word"],
  | "principal"
  | "principalHighlight"
  | "partOfSpeech"
  | "alsoPartOfSpeech"
  | "class"
  | "gender"
  | "declension"
  | "conjugation"
  | "properNameKind"
>;

export type CuratedLookupResult = {
  ok: true;
  query: string;
  stopword: boolean;
  matches: WordSuggestion[];
  /** Curated glosses plus the word page's principal parts and grammar, shown under the headword. */
  word:
    | ({
        key: string;
        headword: string;
        definitions: Array<{ rank: number; text: string }>;
      } & WordGrammar)
    | null;
};

const NO_GRAMMAR: WordGrammar = {
  principal: null,
  principalHighlight: null,
  partOfSpeech: null,
  alsoPartOfSpeech: null,
  class: "other",
  gender: null,
  declension: null,
  conjugation: null,
  properNameKind: null,
};

function wordGrammar(key: string, letterform: LatinLetterform): WordGrammar {
  const summary = loadWordSummary(key, letterform);
  if (!summary) return NO_GRAMMAR;
  return {
    principal: summary.principal,
    principalHighlight: summary.principalHighlight,
    partOfSpeech: summary.partOfSpeech,
    alsoPartOfSpeech: summary.alsoPartOfSpeech,
    class: summary.class,
    gender: summary.gender,
    declension: summary.declension,
    conjugation: summary.conjugation,
    properNameKind: summary.properNameKind,
  };
}

const curatedByKey = dictionaryDb.prepare(`
  SELECT rank, definition
  FROM curated_definitions
  WHERE entry_key = ?
  ORDER BY rank
`);

const entryHeadword = dictionaryDb.prepare(`
  SELECT entry_key, title_orthography
  FROM entries
  WHERE entry_key = ?
`);

function wordFromKey(key: string, matches: WordSuggestion[], letterform: LatinLetterform): CuratedLookupResult["word"] {
  const rows = curatedByKey.all(key) as Array<{ rank: number; definition: string }>;
  if (rows.length === 0) return null;

  const entry = entryHeadword.get(key) as { entry_key: string; title_orthography: string | null } | undefined;
  const fallback = matches.find((match) => match.key === key);
  const headword =
    entry !== undefined
      ? displayHeadword(entry.entry_key, entry.title_orthography, letterform)
      : (fallback?.headword ?? key);

  return {
    key,
    headword,
    definitions: rows.map((row) => ({ rank: row.rank, text: row.definition.trim() })).filter((row) => row.text),
    ...wordGrammar(key, letterform),
  };
}

/** Resolve a query to curated learner glosses only (no Lewis & Short). */
export function lookupCurated(rawQuery: string, options: CuratedLookupOptions = {}): CuratedLookupResult {
  const letterform = options.letterform ?? DEFAULT_LATIN_LETTERFORM;
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { ok: true, query: "", stopword: false, matches: [], word: null };
  }

  const searchOptions: SearchFormsOptions = {
    letterform,
    mode: options.mode,
    contextLatin: options.contextLatin,
  };
  const stopword = options.mode === "english" && isEnglishStopword(trimmed);

  const { query, matches: allMatches } = searchForms(trimmed, searchOptions);
  const matches = allMatches.slice(0, LOOKUP_MATCH_LIMIT);

  if (stopword || matches.length === 0) {
    return { ok: true, query, stopword, matches: [], word: null };
  }

  const word = wordFromKey(matches[0].key, matches, letterform);

  return {
    ok: true,
    query,
    stopword: false,
    matches,
    word,
  };
}

/** Load curated glosses for one entry key (tutor disambiguation pick). */
export function lookupCuratedByKey(
  key: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): CuratedLookupResult["word"] {
  return wordFromKey(key, [], letterform);
}
