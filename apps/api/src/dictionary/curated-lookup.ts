import { dictionaryDb } from "./db.ts";
import { DEFAULT_LATIN_LETTERFORM, displayHeadword, type LatinLetterform } from "./latin.ts";
import { searchForms } from "./search.ts";

export type CuratedLookupResult = {
  ok: true;
  query: string;
  word: {
    key: string;
    headword: string;
    definitions: Array<{ rank: number; text: string }>;
  } | null;
};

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

/** Resolve a single query to curated learner glosses only (no Lewis & Short). */
export function lookupCurated(
  rawQuery: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): CuratedLookupResult {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { ok: true, query: "", word: null };
  }

  const { query, matches } = searchForms(trimmed, letterform);
  if (matches.length === 0) {
    return { ok: true, query, word: null };
  }

  const key = matches[0].key;
  const rows = curatedByKey.all(key) as Array<{ rank: number; definition: string }>;
  if (rows.length === 0) {
    return { ok: true, query, word: null };
  }

  const entry = entryHeadword.get(key) as { entry_key: string; title_orthography: string | null } | undefined;
  const headword =
    entry !== undefined
      ? displayHeadword(entry.entry_key, entry.title_orthography, letterform)
      : matches[0].headword;

  return {
    ok: true,
    query,
    word: {
      key,
      headword,
      definitions: rows.map((row) => ({ rank: row.rank, text: row.definition.trim() })).filter((row) => row.text),
    },
  };
};
