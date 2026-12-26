import { entryReference } from "./entry-reference.ts";
import { dictionaryDb } from "./db.ts";
import {
  DEFAULT_LATIN_LETTERFORM,
  displayHeadword,
  ijKeyVariants,
  lemmaFromKey,
  normalizeSearch,
  type LatinLetterform,
} from "./latin.ts";
import { candidateRowids } from "./key-index.ts";
import { classifyPart } from "./paradigm.ts";
import { applyPrimaryGlosses } from "./gloss-loader.ts";
import { englishPhrase, GLOSS_TIER_BOUNDARY_RANK1, GLOSS_TIER_LEADING, searchEnglishGlosses } from "./english-gloss.ts";
import { paradigmNumbers } from "./match-meta.ts";
import { matchesPartsOfSpeech, partOfSpeechLabel, type PartOfSpeechFilter } from "./part-of-speech.ts";
import { secondaryPartOfSpeech } from "./secondary-part-of-speech.ts";
import { properNameKind } from "./proper-name.ts";
import { SUGGESTION_LIMIT, suggestWords, type SuggestionList, type WordSuggestion } from "./suggest.ts";
import {
  entriesWithForm,
  entriesWithImperative,
  entriesWithInfinitive,
  entriesWithParticiple,
  entriesWithPassiveInfinitive,
} from "./form-index.ts";

export type SearchMode = "dictionary" | "english" | "latin";

export type SearchFormsOptions = {
  letterform?: LatinLetterform;
  mode?: SearchMode;
  /** Latin reference text for English gloss disambiguation. */
  contextLatin?: string;
  /** Keep only entries in these part-of-speech groups (all when omitted or empty). */
  partsOfSpeech?: ReadonlySet<PartOfSpeechFilter>;
};

const LEMMA_COLUMNS = `
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
         e.declension, e.gender, e.main_notes, g.definition AS gloss
  FROM entries e
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1`;
const lemmaByRowid = dictionaryDb.prepare(`${LEMMA_COLUMNS} WHERE e.rowid = ?`);
const lemmaBySql = dictionaryDb.prepare(`${LEMMA_COLUMNS}
  WHERE e.entry_key = ? COLLATE NOCASE
     OR lower(e.entry_key) GLOB ?
`);

/**
 * `entry_key = v COLLATE NOCASE OR lower(entry_key) GLOB v || '[0-9]*'`. The key index answers it
 * without a table scan when `v` has no ASCII capital (the GLOB side compares it unlowered) and no
 * GLOB metacharacter; otherwise SQLite does.
 */
function byLemma(variant: string): EntryRow[] {
  const rowids = /[A-Z]/.test(variant) ? null : candidateRowids(variant);
  if (!rowids) return lemmaBySql.all(variant, `${variant}[0-9]*`) as EntryRow[];
  return rowids.flatMap((rowid) => (lemmaByRowid.get(rowid) as EntryRow | undefined) ?? []);
}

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

const byKey = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.part_of_speech, e.title_genitive,
         e.declension, e.gender, e.main_notes, g.definition AS gloss
  FROM entries e
  LEFT JOIN curated_definitions g ON g.entry_key = e.entry_key AND g.rank = 1
  WHERE e.entry_key = ?
`);

/**
 * Headword itself, then entries with a curated gloss (the common words), then key order.
 * Within each gloss tier an entry reached only through its imperative, passive infinitive,
 * participle, or gerund comes after one whose grid holds the form: rege finds rex (ablative) before rego (imperative), regi
 * finds rex before rego (passive infinitive). A glossed verb reached through its active or
 * deponent infinitive comes before both: amare finds amo before amarus.
 */
const HEADWORD_RANK = 0;
const GLOSSED_INFINITIVE_RANK = 1;
const GLOSSED_RANK = 2;
const GLOSSED_SECONDARY_RANK = 3;
const UNGLOSSED_RANK = 4;
const UNGLOSSED_SECONDARY_RANK = 5;

/** How an entry was reached: secondary is an imperative, passive infinitive, participle, or gerund. */
type FormSource = "infinitive" | "grid" | "secondary";

export function findInflectedFormMatches(
  form: string,
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
  partsOfSpeech?: ReadonlySet<PartOfSpeechFilter>,
): WordSuggestion[] {
  const found = new Map<string, RankedMatch>();
  const add = (row: EntryRow, source: FormSource) => {
    if (found.has(row.entry_key)) return;
    const headword =
      lemmaFromKey(row.entry_key) === form || normalizeSearch(row.title_orthography?.trim() ?? "") === form;
    const glossed = Boolean(row.gloss?.trim());
    const rank = headword
      ? HEADWORD_RANK
      : source === "secondary"
        ? glossed
          ? GLOSSED_SECONDARY_RANK
          : UNGLOSSED_SECONDARY_RANK
        : !glossed
          ? UNGLOSSED_RANK
          : source === "infinitive"
            ? GLOSSED_INFINITIVE_RANK
            : GLOSSED_RANK;
    found.set(row.entry_key, { rank, match: toMatch(row, letterform) });
  };

  const addAll = (keys: readonly string[], source: FormSource) => {
    for (const key of keys) {
      const row = byKey.get(key) as EntryRow | undefined;
      if (row) add(row, source);
    }
  };

  // Active and deponent infinitives (videre → video, mori → morior), ranked before the grid hits.
  addAll(entriesWithInfinitive(form), "infinitive");
  // Every form in the word pages' grids, looked up directly (covers perfect stems and
  // third-declension oblique stems: vidit → video, regis → rex).
  addAll(entriesWithForm(form), "grid");
  // Imperatives (vide → video, dic → dico), passive infinitives (videri → video), participles and
  // gerunds (videntem, videndi → video), ranked after the grid hits above.
  addAll(entriesWithImperative(form), "secondary");
  addAll(entriesWithPassiveInfinitive(form), "secondary");
  addAll(entriesWithParticiple(form), "secondary");
  // Headwords spelled like the query (including words with no generated table).
  for (const variant of ijKeyVariants(form)) {
    for (const row of byLemma(variant)) add(row, "grid");
  }
  return applyPrimaryGlosses(
    [...found.values()]
      .filter((item) =>
        matchesPartsOfSpeech(item.match.partOfSpeech, partsOfSpeech, secondaryPartOfSpeech(item.match.key)),
      )
      .sort((left, right) => left.rank - right.rank || compareKeys(left.match.key, right.match.key))
      .map((item) => item.match)
      .slice(0, SUGGESTION_LIMIT),
  );
}

/**
 * Type-ahead suggestions: dictionary words the typed text is an inflected form of
 * (videt → video, agricolam → agricola), then headwords and glosses that start with it.
 */
export function suggestWithForms(
  rawQuery: string,
  letterformOrOptions: LatinLetterform | SearchFormsOptions = DEFAULT_LATIN_LETTERFORM,
): SuggestionList {
  const options: SearchFormsOptions =
    typeof letterformOrOptions === "string" ? { letterform: letterformOrOptions } : letterformOrOptions;
  const letterform = options.letterform ?? DEFAULT_LATIN_LETTERFORM;
  const mode = options.mode ?? "dictionary";
  if (mode === "english") {
    return searchForms(rawQuery, options);
  }

  const partsOfSpeech = options.partsOfSpeech;
  const prefix = suggestWords(rawQuery, { letterform, mode, partsOfSpeech });
  if (!prefix.query) return prefix;
  const seen = new Set<string>();
  const matches: WordSuggestion[] = [];
  for (const match of [...findInflectedFormMatches(prefix.query, letterform, partsOfSpeech), ...prefix.matches]) {
    if (seen.has(match.key)) continue;
    seen.add(match.key);
    matches.push(match);
  }
  return { ...prefix, matches: matches.slice(0, SUGGESTION_LIMIT) };
}

/**
 * Whether a Latin form match is a common word rather than a name (capitalized key). The Lewis &
 * Short senses quote common words in lower case (cave, amo), so such a query is not looked up in
 * them. Names they quote with a capital, which the case-sensitive sense match passes over, so an
 * English word that is only spelled like a name's form still is: scythe (Scythes), zone (Zone).
 */
function hasCommonWord(matches: readonly WordSuggestion[]): boolean {
  return matches.some((match) => !/^[A-Z]/.test(match.key));
}

/**
 * Whether an English search may also read the Lewis & Short senses, which quote Latin. Not for a
 * query that is a headword, a form in the word pages' grids, or an imperative (cave, amo). Beans
 * (from beo) and humans (from humo) are Latin only as a participle, so there a curated gloss that
 * holds the word decides that it is English; amandi has none.
 */
function lexiconFor(form: string, formMatches: readonly WordSuggestion[]): boolean | "with-curated" {
  if (!hasCommonWord(formMatches)) return true;
  const latin =
    entriesWithForm(form).length > 0 ||
    entriesWithImperative(form).length > 0 ||
    ijKeyVariants(form).some((variant) => byLemma(variant).length > 0);
  return latin ? false : "with-curated";
}

export function searchForms(
  rawQuery: string,
  letterformOrOptions: LatinLetterform | SearchFormsOptions = DEFAULT_LATIN_LETTERFORM,
  legacyLetterform?: LatinLetterform,
): SuggestionList {
  const options: SearchFormsOptions =
    typeof letterformOrOptions === "string" ? { letterform: letterformOrOptions } : letterformOrOptions;
  const letterform = options.letterform ?? legacyLetterform ?? DEFAULT_LATIN_LETTERFORM;
  const mode = options.mode ?? "dictionary";

  const form = normalizeSearch(rawQuery);
  if (mode === "english") {
    const { stopword, matches } = searchEnglishGlosses(rawQuery, {
      letterform,
      contextLatin: options.contextLatin,
      partsOfSpeech: options.partsOfSpeech,
      lexicon: !form || lexiconFor(form, findInflectedFormMatches(form, letterform)),
    });
    if (stopword) return { ok: true, query: englishPhrase(rawQuery).toLowerCase(), matches: [] };
    return { ok: true, query: form || englishPhrase(rawQuery).toLowerCase().replace(/\s+/g, ""), matches };
  }

  if (!form) return { ok: true, query: "", matches: [] };

  const formMatches = findInflectedFormMatches(form, letterform, options.partsOfSpeech);
  // A query that is itself a Latin headword (malum) keeps only English hits in an entry's
  // rank-1 gloss. Lower-ranked definitions quote Latin ("malum immedicabile cancer" under
  // cancer) and hold incidental words, so a match there is noise beside the Latin entries.
  const latinHeadword = formMatches.some((match) => lemmaFromKey(match.key) === form);
  const phrase = englishPhrase(rawQuery);
  const searchEnglish = (maxTier: number | undefined) =>
    searchEnglishGlosses(rawQuery, {
      letterform,
      contextLatin: options.contextLatin,
      partsOfSpeech: options.partsOfSpeech,
      maxTier,
      lexicon: lexiconFor(form, formMatches),
    });
  const withEnglish = mode !== "latin" && phrase.length > 0;

  // An English word that in Latin is only a name (scythe: Scythes, a Scythian; zone: Zone, a town)
  // is searched in full, and the names follow what it means. They keep a place in a full list.
  // A name's own headword (cilicia, triarius) takes more to be read as English than a form of it.
  if (withEnglish && formMatches.length > 0 && !hasCommonWord(formMatches)) {
    const { englishEvidence, stopword, matches } = searchEnglish(undefined);
    if (englishEvidence >= (latinHeadword ? 2 : 1) && !stopword && matches.length > 0) {
      const nameKeys = new Set(formMatches.map((match) => match.key));
      const words = matches.filter((match) => !nameKeys.has(match.key));
      const room = Math.max(0, SUGGESTION_LIMIT - formMatches.length);
      return { ok: true, query: form, matches: [...words.slice(0, room), ...formMatches] };
    }
  }

  const english = withEnglish ? searchEnglish(latinHeadword ? GLOSS_TIER_BOUNDARY_RANK1 : undefined) : null;
  const preferEnglish =
    english?.bestTier !== null && english?.bestTier !== undefined && english.bestTier <= GLOSS_TIER_LEADING;

  const found = new Map<string, RankedMatch>();
  for (const match of formMatches) {
    if (preferEnglish && lemmaFromKey(match.key) !== form) continue;
    found.set(match.key, { rank: FORM_RANK, match });
  }

  if (english && !english.stopword) {
    let glossRank = preferEnglish ? FORM_RANK : 10;
    for (const match of english.matches) {
      const existing = found.get(match.key);
      if (existing && existing.rank <= glossRank) {
        // It keeps its place in the English order, so Hercules stays above "daughter of a Hercules".
        glossRank += 1;
        continue;
      }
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
    reference: entryReference(row.entry_key, letterform),
  };
}

function compareKeys(left: string, right: string): number {
  const folded = left.toLowerCase().localeCompare(right.toLowerCase());
  if (folded !== 0) return folded;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
