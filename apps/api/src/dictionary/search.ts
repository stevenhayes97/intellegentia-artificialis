import { dictionaryDb } from "./db.ts";
import {
  DEFAULT_LATIN_LETTERFORM,
  displayHeadword,
  ijKeyVariants,
  lemmaFromKey,
  normalizeSearch,
  type LatinLetterform,
} from "./latin.ts";
import {
  classifyPart,
  conjugationTable,
  declensionTable,
  lemmaCandidates,
  parseVerbHeader,
  tableContains,
} from "./paradigm.ts";
import { applyPrimaryGlosses } from "./gloss-loader.ts";
import { englishPhrase, searchEnglishGlosses } from "./english-gloss.ts";
import { paradigmNumbers } from "./match-meta.ts";
import { partOfSpeechLabel } from "./part-of-speech.ts";
import { properNameKind } from "./proper-name.ts";
import { SUGGESTION_LIMIT, type SuggestionList, type WordSuggestion } from "./suggest.ts";

export type SearchMode = "dictionary" | "english";

export type SearchFormsOptions = {
  letterform?: LatinLetterform;
  mode?: SearchMode;
  /** Latin reference text for English gloss disambiguation. */
  contextLatin?: string;
};

const byLemma = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
         e.declension, e.gender, e.main_notes, g.definition AS gloss
  FROM entries e
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
  WHERE e.entry_key = ? COLLATE NOCASE
     OR e.entry_key GLOB ?
`);

type EntryRow = {
  entry_key: string;
  title_orthography: string | null;
  part_of_speech: string | null;
  title_genitive: string | null;
  declension: number | null;
  gender: string | null;
  main_notes: string | null;
  gloss: string | null;
};

/** Latin form hits sort ahead of every English gloss tier in dictionary mode. */
const FORM_RANK = 0;

type RankedMatch = { rank: number; match: WordSuggestion };

function findInflectedFormMatches(
  form: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): WordSuggestion[] {
  const found = new Map<string, RankedMatch>();
  for (const lemma of [form, ...lemmaCandidates(form)]) {
    for (const variant of ijKeyVariants(lemma)) {
      const glob = `${variant}[0-9]*`;
      for (const row of byLemma.all(variant, glob) as EntryRow[]) {
        if (found.has(row.entry_key) || !producesForm(row, form)) continue;
        found.set(row.entry_key, { rank: FORM_RANK, match: toMatch(row, letterform) });
      }
    }
  }
  return applyPrimaryGlosses(
    [...found.values()]
      .sort((left, right) => left.rank - right.rank || compareKeys(left.match.key, right.match.key))
      .map((item) => item.match)
      .slice(0, SUGGESTION_LIMIT),
  );
}

export function searchForms(
  rawQuery: string,
  letterformOrOptions: LatinLetterform | SearchFormsOptions = DEFAULT_LATIN_LETTERFORM,
  legacyLetterform?: LatinLetterform,
): SuggestionList {
  const options: SearchFormsOptions =
    typeof letterformOrOptions === "string"
      ? { letterform: letterformOrOptions }
      : letterformOrOptions;
  const letterform = options.letterform ?? legacyLetterform ?? DEFAULT_LATIN_LETTERFORM;
  const mode = options.mode ?? "dictionary";

  const form = normalizeSearch(rawQuery);
  if (mode === "english") {
    const { stopword, matches } = searchEnglishGlosses(rawQuery, {
      letterform,
      contextLatin: options.contextLatin,
    });
    if (stopword) return { ok: true, query: englishPhrase(rawQuery).toLowerCase(), matches: [] };
    return { ok: true, query: form || englishPhrase(rawQuery).toLowerCase().replace(/\s+/g, ""), matches };
  }

  if (!form) return { ok: true, query: "", matches: [] };

  const found = new Map<string, RankedMatch>();
  for (const match of findInflectedFormMatches(form, letterform)) {
    found.set(match.key, { rank: FORM_RANK, match });
  }

  const phrase = englishPhrase(rawQuery);
  if (phrase) {
    const { matches: englishMatches } = searchEnglishGlosses(rawQuery, {
      letterform,
      contextLatin: options.contextLatin,
    });
    let glossRank = 10;
    for (const match of englishMatches) {
      if (found.has(match.key)) continue;
      found.set(match.key, { rank: glossRank, match });
      glossRank += 1;
    }
  }

  const matches = [...found.values()]
    .sort((left, right) => left.rank - right.rank || compareKeys(left.match.key, right.match.key))
    .map((item) => item.match)
    .slice(0, SUGGESTION_LIMIT);
  return { ok: true, query: form, matches };
}

function producesForm(row: EntryRow, form: string): boolean {
  if (lemmaFromKey(row.entry_key) === form) return true;
  const orthography = row.title_orthography?.trim() ?? "";
  if (orthography && normalizeSearch(orthography) === form) return true;

  const className = classifyPart(row.part_of_speech);
  const table =
    className === "verb"
      ? conjugationTable(parseVerbHeader(row.main_notes, row.entry_key))
      : declensionTable({
          className,
          declension: typeof row.declension === "number" ? row.declension : null,
          gender: row.gender,
          orthography: row.title_orthography,
          genitive: row.title_genitive,
          mainNotes: row.main_notes,
          key: row.entry_key,
        });
  return tableContains(table, form);
}

function toMatch(row: EntryRow, letterform: LatinLetterform): WordSuggestion {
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
}

function compareKeys(left: string, right: string): number {
  const folded = left.toLowerCase().localeCompare(right.toLowerCase());
  if (folded !== 0) return folded;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}