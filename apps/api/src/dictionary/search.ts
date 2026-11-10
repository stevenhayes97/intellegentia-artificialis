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
import { paradigmNumbers } from "./match-meta.ts";
import { partOfSpeechLabel } from "./part-of-speech.ts";
import { SUGGESTION_LIMIT, type SuggestionList, type WordSuggestion } from "./suggest.ts";

const byLemma = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
         e.declension, e.gender, e.main_notes, g.definition AS gloss
  FROM entries e
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
  WHERE e.entry_key = ? COLLATE NOCASE
     OR e.entry_key GLOB ?
`);

// English -> Latin: scan every custom definition, not just the rank-1 gloss.
// An entry surfaces once, at its best (lowest) matching rank; ties fall back to the key.
const byDefinition = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
         e.declension, e.gender, e.main_notes, g.definition AS gloss,
         MIN(d.rank) AS match_rank
  FROM curated_definitions d
  JOIN entries e ON e.entry_key = d.entry_key
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
  WHERE UPPER(d.definition) LIKE UPPER(?) ESCAPE '\\'
  GROUP BY e.entry_key
  ORDER BY match_rank, e.entry_key COLLATE NOCASE, e.entry_key
  LIMIT ${SUGGESTION_LIMIT}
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

type DefinitionRow = EntryRow & { match_rank: number };

/** Latin form hits sort ahead of every definition rank. */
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

/** True when `rawQuery` is a Lewis & Short headword or an attested inflected form (not English gloss hits). */
export function isAttestedLatinForm(
  rawQuery: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): boolean {
  const form = normalizeSearch(rawQuery);
  if (!form) return false;
  return findInflectedFormMatches(form, letterform).length > 0;
}

export function searchForms(
  rawQuery: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): SuggestionList {
  const form = normalizeSearch(rawQuery);
  if (!form) return { ok: true, query: "", matches: [] };

  const found = new Map<string, RankedMatch>();
  for (const match of findInflectedFormMatches(form, letterform)) {
    found.set(match.key, { rank: FORM_RANK, match });
  }

  const phrase = englishPhrase(rawQuery);
  if (phrase) {
    for (const row of byDefinition.all(likeContains(phrase)) as DefinitionRow[]) {
      if (found.has(row.entry_key)) continue;
      found.set(row.entry_key, { rank: row.match_rank, match: toMatch(row, letterform) });
    }
  }

  const matches = [...found.values()]
    .sort((left, right) => left.rank - right.rank || compareKeys(left.match.key, right.match.key))
    .map((item) => item.match)
    .slice(0, SUGGESTION_LIMIT);
  return { ok: true, query: form, matches };
}

/** Keep spaces so multi-word English ("young girl") can match inside a definition. */
function englishPhrase(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function likeContains(phrase: string): string {
  return `%${phrase.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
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
  return {
    key: row.entry_key,
    headword: displayHeadword(row.entry_key, row.title_orthography, letterform),
    partOfSpeech: partOfSpeechLabel(row),
    class: classifyPart(partOfSpeech),
    gloss: row.gloss?.trim() || null,
    declension: numbers.declension,
    conjugation: numbers.conjugation,
  };
}

function compareKeys(left: string, right: string): number {
  const folded = left.toLowerCase().localeCompare(right.toLowerCase());
  if (folded !== 0) return folded;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
