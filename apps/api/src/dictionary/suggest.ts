import { backgroundBuild } from "./background-build.ts";
import { dictionaryDb } from "./db.ts";
import { sqliteLower } from "./key-index.ts";
import {
  DEFAULT_LATIN_LETTERFORM,
  displayHeadword,
  ijKeyVariants,
  normalizeSearch,
  type LatinLetterform,
} from "./latin.ts";
import { applyPrimaryGlosses } from "./gloss-loader.ts";
import { paradigmNumbers } from "./match-meta.ts";
import { matchesPartsOfSpeech, partOfSpeechLabel, type PartOfSpeechFilter } from "./part-of-speech.ts";
import { secondaryPartOfSpeech } from "./secondary-part-of-speech.ts";
import { classifyPart, type WordClass } from "./paradigm.ts";
import { properNameKind, type ProperNameKind } from "./proper-name.ts";
import { entryReference, type EntryReference } from "./entry-reference.ts";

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
  /** Set for false readings and entries that only point to another entry. */
  reference: EntryReference | null;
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
  /** Keep only entries in these part-of-speech groups (all when omitted or empty). */
  partsOfSpeech?: ReadonlySet<PartOfSpeechFilter>;
};

/** Rows read before a part-of-speech filter, so filtering does not empty the list. */
const FILTERED_CANDIDATE_LIMIT = 500;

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
  const filtered = Boolean(options.partsOfSpeech?.size);
  const rows = rowsWithPrefix(
    keyVariants,
    mode === "latin" ? null : query,
    filtered ? FILTERED_CANDIDATE_LIMIT : SUGGESTION_LIMIT,
  );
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
      reference: entryReference(row.entry_key, letterform),
    };
  });
  const kept = matches
    .filter((match) =>
      matchesPartsOfSpeech(match.partOfSpeech, options.partsOfSpeech, secondaryPartOfSpeech(match.key)),
    )
    .slice(0, SUGGESTION_LIMIT);
  return { ok: true, query, matches: applyPrimaryGlosses(kept) };
}

const suggestionByRowid = dictionaryDb.prepare(`${suggestionSelect} WHERE e.rowid = ?`);

/** An entry's key and rank-1 gloss, lower-cased the way SQLite's LIKE compares them (ASCII only). */
type PrefixRow = { rowid: number; key: string; gloss: string | null };

/** Every entry in the order suggestions are listed, so a keystroke does not scan and sort the table. */
const prefixIndex = backgroundBuild(function* () {
  const built: PrefixRow[] = [];
  const rows = dictionaryDb
    .prepare(
      `SELECT e.rowid AS rowid, e.entry_key AS key, g.definition AS gloss
       FROM entries e
       LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
       ORDER BY e.entry_key COLLATE NOCASE, e.entry_key`,
    )
    .iterate() as Iterable<PrefixRow>;
  for (const { rowid, key, gloss } of rows) {
    built.push({ rowid, key: sqliteLower(key), gloss: gloss === null ? null : sqliteLower(gloss) });
    yield;
  }
  return built;
});

export function warmSuggestions(): Promise<void> {
  return prefixIndex.warm();
}

/** The first `limit` entries whose key starts with a variant, or whose rank-1 gloss starts with `gloss`. */
function rowsWithPrefix(keyVariants: readonly string[], gloss: string | null, limit: number): SuggestionRow[] {
  const found: SuggestionRow[] = [];
  for (const row of prefixIndex.get()) {
    const hit =
      keyVariants.some((variant) => row.key.startsWith(variant)) ||
      (gloss !== null && row.gloss !== null && row.gloss.startsWith(gloss));
    if (!hit) continue;
    found.push(suggestionByRowid.get(row.rowid) as SuggestionRow);
    if (found.length === limit) break;
  }
  return found;
}
