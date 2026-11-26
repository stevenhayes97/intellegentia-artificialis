import { dictionaryDb } from "./db.ts";
import {
  DEFAULT_LATIN_LETTERFORM,
  displayHeadword,
  ijKeyVariants,
  normalizeSearch,
  type LatinLetterform,
} from "./latin.ts";
import { applyPrimaryGlosses } from "./gloss-loader.ts";
import { paradigmNumbers } from "./match-meta.ts";
import { partOfSpeechLabel } from "./part-of-speech.ts";
import { classifyPart, type WordClass } from "./paradigm.ts";
import { properNameKind, type ProperNameKind } from "./proper-name.ts";

export const SUGGESTION_LIMIT = 25;

export type WordSuggestion = {
  key: string;
  headword: string;
  partOfSpeech: string | null;
  class: WordClass;
  gloss: string | null;
  gender: string | null;
  declension: number | null;
  conjugation: number | null;
  properNameKind: ProperNameKind | null;
};

export type SuggestionList = {
  ok: true;
  query: string;
  matches: WordSuggestion[];
};

const suggestionSelect = `
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.declension, e.gender, e.main_notes,
         g.definition AS gloss
  FROM entries e
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
`;

type SuggestionRow = {
  entry_key: string;
  title_orthography: string | null;
  part_of_speech: string | null;
  declension: number | null;
  gender: string | null;
  main_notes: string | null;
  gloss: string | null;
};

export type SuggestWordsOptions = {
  letterform?: LatinLetterform;
  mode?: "dictionary" | "english" | "latin";
};

export function suggestWords(
  rawQuery: string,
  letterformOrOptions: LatinLetterform | SuggestWordsOptions = DEFAULT_LATIN_LETTERFORM,
): SuggestionList {
  const options: SuggestWordsOptions =
    typeof letterformOrOptions === "string" ? { letterform: letterformOrOptions } : letterformOrOptions;
  const letterform = options.letterform ?? DEFAULT_LATIN_LETTERFORM;
  const mode = options.mode ?? "dictionary";
  const query = normalizeSearch(rawQuery);
  if (!query) return { ok: true, query: "", matches: [] };

  const keyVariants = ijKeyVariants(query);
  const keyClauses = keyVariants.map(() => "e.entry_key LIKE ? ESCAPE '\\'").join(" OR ");
  const glossClause = mode === "latin" ? "" : " OR g.definition LIKE ? ESCAPE '\\'";
  const sql = `${suggestionSelect}
  WHERE (${keyClauses})${glossClause}
  ORDER BY e.entry_key COLLATE NOCASE, e.entry_key
  LIMIT ${SUGGESTION_LIMIT}`;
  const params = [...keyVariants.map(likePrefix), ...(mode === "latin" ? [] : [likePrefix(query)])];
  const rows = dictionaryDb.prepare(sql).all(...params) as SuggestionRow[];
  const matches = rows.map((row) => {
    const partOfSpeech = row.part_of_speech?.trim() || null;
    const numbers = paradigmNumbers(row);
    const className = classifyPart(partOfSpeech);
    return {
      key: row.entry_key,
      headword: displayHeadword(row.entry_key, row.title_orthography, letterform),
      partOfSpeech: partOfSpeechLabel(row),
      class: className,
      gloss: row.gloss?.trim() || null,
      gender: row.gender?.trim() || null,
      declension: numbers.declension,
      conjugation: numbers.conjugation,
      properNameKind: properNameKind(row.entry_key, className),
    };
  });
  return { ok: true, query, matches: applyPrimaryGlosses(matches) };
}

function likePrefix(query: string): string {
  return `${query.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}
