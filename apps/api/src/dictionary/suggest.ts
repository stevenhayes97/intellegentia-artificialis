import { dictionaryDb } from "./db.ts";
import { displayHeadword, normalizeSearch } from "./latin.ts";
import { applyPrimaryGlosses } from "./gloss-loader.ts";
import { paradigmNumbers } from "./match-meta.ts";
import { classifyPart, type WordClass } from "./paradigm.ts";

export const SUGGESTION_LIMIT = 25;

export type WordSuggestion = {
  key: string;
  headword: string;
  partOfSpeech: string | null;
  class: WordClass;
  gloss: string | null;
  declension: number | null;
  conjugation: number | null;
};

export type SuggestionList = {
  ok: true;
  query: string;
  matches: WordSuggestion[];
};

const suggestions = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.declension, e.main_notes,
         g.definition AS gloss
  FROM entries e
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
  WHERE e.entry_key LIKE ? ESCAPE '\\'
     OR g.definition LIKE ? ESCAPE '\\'
  ORDER BY e.entry_key COLLATE NOCASE, e.entry_key
  LIMIT ${SUGGESTION_LIMIT}
`);

type SuggestionRow = {
  entry_key: string;
  title_orthography: string | null;
  part_of_speech: string | null;
  declension: number | null;
  main_notes: string | null;
  gloss: string | null;
};

export function suggestWords(rawQuery: string): SuggestionList {
  const query = normalizeSearch(rawQuery);
  if (!query) return { ok: true, query: "", matches: [] };

  const pattern = likePrefix(query);
  const rows = suggestions.all(pattern, pattern) as SuggestionRow[];
  const matches = rows.map((row) => {
    const partOfSpeech = row.part_of_speech?.trim() || null;
    const numbers = paradigmNumbers(row);
    return {
      key: row.entry_key,
      headword: displayHeadword(row.entry_key, row.title_orthography),
      partOfSpeech,
      class: classifyPart(partOfSpeech),
      gloss: row.gloss?.trim() || null,
      declension: numbers.declension,
      conjugation: numbers.conjugation,
    };
  });
  return { ok: true, query, matches: applyPrimaryGlosses(matches) };
}

function likePrefix(query: string): string {
  return `${query.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}
