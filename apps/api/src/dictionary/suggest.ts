import { dictionaryDb } from "./db.ts";
import { classifyPart, type WordClass } from "./paradigm.ts";
import { displayHeadword, normalizeSearch } from "./latin.ts";

export const SUGGESTION_LIMIT = 25;

export type WordSuggestion = {
  key: string;
  headword: string;
  partOfSpeech: string | null;
  class: WordClass;
  gloss: string | null;
};

export type SuggestionList = {
  ok: true;
  query: string;
  matches: WordSuggestion[];
};

const suggestions = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, g.definition AS gloss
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
  gloss: string | null;
};

export function suggestWords(rawQuery: string): SuggestionList {
  const query = normalizeSearch(rawQuery);
  if (!query) return { ok: true, query: "", matches: [] };

  const pattern = likePrefix(query);
  const rows = suggestions.all(pattern, pattern) as SuggestionRow[];
  return {
    ok: true,
    query,
    matches: rows.map((row) => {
      const partOfSpeech = row.part_of_speech?.trim() || null;
      return {
        key: row.entry_key,
        headword: displayHeadword(row.entry_key, row.title_orthography),
        partOfSpeech,
        class: classifyPart(partOfSpeech),
        gloss: row.gloss?.trim() || null,
      };
    }),
  };
}

function likePrefix(query: string): string {
  return `${query.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}
