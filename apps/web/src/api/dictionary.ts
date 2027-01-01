import {
  flashcardQuery,
  readFlashcardDeck,
  readFlashcardThemes,
  type Flashcard,
  type FlashcardDeck,
  type FlashcardSettings,
  type FlashcardTheme,
} from "../flashcards.ts";
import { isRecord, nonBlankOrNull, oneOf, stringOrNull } from "../json.ts";
import { partsOfSpeechParam, type PartOfSpeechFilter, type SearchLanguage } from "../search-language.ts";
import type { DailyNoun, Declension } from "../word-of-the-day.ts";
import { ApiError, fetchJson, GENERIC_DICTIONARY_UNAVAILABLE, requestJson } from "./client.ts";
import { readCuratedLookup, readParadigm, readSuggestions, readWordPage } from "./word-readers.ts";
import type { CuratedLookup, ParadigmHit, WordPage, WordSuggestions } from "./word-types.ts";

export type { PartOfSpeechFilter, SearchLanguage };

/** The dictionary's calls. None of them uses the tutor. */

export const WORD_NOT_FOUND_MESSAGE = "No dictionary entry matches that word.";

const DECLENSION_NAMES = new Set<Declension>(["I", "II", "III", "IV", "V"]);

/** Web app always uses classical I; matches the API default when the param is omitted. */
function withLatinLetterform(path: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}letterform=i`;
}

async function getJson(path: string): Promise<unknown> {
  return requestJson(path, { method: "GET" }, GENERIC_DICTIONARY_UNAVAILABLE, GENERIC_DICTIONARY_UNAVAILABLE);
}

/** What a reader made of an answer, or the dictionary's error when the answer was unusable. */
function requireAnswer<T>(answer: T | null): T {
  if (!answer) throw new ApiError(GENERIC_DICTIONARY_UNAVAILABLE);
  return answer;
}

export function searchQuerySuffix(
  query: string,
  language?: SearchLanguage,
  partsOfSpeech: readonly PartOfSpeechFilter[] = [],
): string {
  const params = new URLSearchParams({ q: query });
  if (language === "english") params.set("mode", "english");
  else if (language === "latin") params.set("mode", "latin");
  const pos = language ? partsOfSpeechParam(language, partsOfSpeech) : undefined;
  if (pos) params.set("pos", pos);
  return `?${params}`;
}

export async function suggestWords(
  query: string,
  language?: SearchLanguage,
  partsOfSpeech?: readonly PartOfSpeechFilter[],
): Promise<WordSuggestions> {
  const path = withLatinLetterform(`/api/words${searchQuerySuffix(query, language, partsOfSpeech)}`);
  return requireAnswer(readSuggestions(await getJson(path)));
}

/** Recent searches, newest last, kept in this tab's memory only. */
const recentSearches = new Map<string, { at: number; result: Promise<WordSuggestions> }>();
const RECENT_SEARCH_LIMIT = 20;
const RECENT_SEARCH_MS = 5 * 60_000;

/**
 * Full search. The search bar asks first (one match opens the word at once) and the results page
 * then asks the same thing, as does going back from a word, so a recent answer is used again.
 * Failed searches are not kept.
 */
export function searchWords(
  query: string,
  language?: SearchLanguage,
  partsOfSpeech?: readonly PartOfSpeechFilter[],
): Promise<WordSuggestions> {
  const path = withLatinLetterform(`/api/search${searchQuerySuffix(query, language, partsOfSpeech)}`);
  const recent = recentSearches.get(path);
  if (recent && Date.now() - recent.at < RECENT_SEARCH_MS) return recent.result;

  const entry = { at: Date.now(), result: getJson(path).then((data) => requireAnswer(readSuggestions(data))) };
  recentSearches.delete(path);
  recentSearches.set(path, entry);
  if (recentSearches.size > RECENT_SEARCH_LIMIT) recentSearches.delete(recentSearches.keys().next().value!);
  entry.result.catch(() => {
    if (recentSearches.get(path) === entry) recentSearches.delete(path);
  });
  return entry.result;
}

export type CuratedLookupOptions = {
  mode?: "dictionary" | "english";
  /** Latin reference translation for English disambiguation on the Sentences page. */
  context?: string;
};

/** Lightweight dictionary lookup: curated glosses only, when the form matches. */
export async function lookupCuratedWord(query: string, options: CuratedLookupOptions = {}): Promise<CuratedLookup> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { query: "", stopword: false, matches: [], word: null };
  }
  const params = new URLSearchParams({ q: trimmed });
  if (options.mode) params.set("mode", options.mode);
  if (options.context?.trim()) params.set("context", options.context.trim());
  return requireAnswer(readCuratedLookup(await getJson(withLatinLetterform(`/api/lookup?${params}`))));
}

export async function fetchFlashcardThemes(): Promise<FlashcardTheme[]> {
  return requireAnswer(readFlashcardThemes(await getJson("/api/flashcards/themes")));
}

export async function fetchFlashcards(settings: FlashcardSettings): Promise<FlashcardDeck> {
  const path = withLatinLetterform(`/api/flashcards?${flashcardQuery(settings)}`);
  return requireAnswer(readFlashcardDeck(await getJson(path)));
}

/** The day's five words to learn. */
export async function fetchDailyVocabulary(): Promise<Flashcard[]> {
  return requireAnswer(readFlashcardDeck(await getJson(withLatinLetterform("/api/daily-vocabulary")))).cards;
}

export async function fetchWord(key: string): Promise<WordPage> {
  try {
    return requireAnswer(readWordPage(await getJson(withLatinLetterform(`/api/words/${encodeURIComponent(key)}`))));
  } catch (err) {
    // A 404 means the key names no entry (a hand-typed or stale link), not an outage.
    if (err instanceof ApiError && err.status === 404) throw new ApiError(WORD_NOT_FOUND_MESSAGE, 404);
    throw err;
  }
}

export async function fetchParadigm(query: string, kind: "noun" | "verb"): Promise<ParadigmHit> {
  const path = withLatinLetterform(`/api/paradigm?q=${encodeURIComponent(query)}&kind=${kind}`);
  return requireAnswer(readParadigm(await getJson(path)));
}

export async function fetchDailyNoun(): Promise<DailyNoun> {
  const { response, data } = await fetchJson(
    withLatinLetterform("/api/word-of-the-day"),
    { method: "GET" },
    GENERIC_DICTIONARY_UNAVAILABLE,
    GENERIC_DICTIONARY_UNAVAILABLE,
  );
  return requireAnswer(response.ok ? readDailyNoun(data) : null);
}

function readDailyNoun(value: unknown): DailyNoun | null {
  if (!isRecord(value) || value.ok !== true) return null;
  const { nominative, genitive } = value;
  const definition = nonBlankOrNull(value.definition);
  const declension = oneOf(DECLENSION_NAMES, stringOrNull(value.declension)?.trim().toUpperCase());
  if (typeof nominative !== "string" || typeof genitive !== "string" || !definition || !declension) return null;
  return {
    key: nonBlankOrNull(value.key),
    nominative,
    genitive,
    genitiveStem: stringOrNull(value.genitiveStem),
    genitiveEnding: stringOrNull(value.genitiveEnding),
    declension,
    definition,
  };
}
