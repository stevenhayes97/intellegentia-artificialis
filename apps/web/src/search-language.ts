export type SearchLanguage = "both" | "english" | "latin";

export const SEARCH_LANGUAGE_OPTIONS: ReadonlyArray<{ value: SearchLanguage; label: string }> = [
  { value: "both", label: "Both" },
  { value: "english", label: "English" },
  { value: "latin", label: "Latin" },
];

export function defaultSearchLanguage(): SearchLanguage {
  return "both";
}

/** Maps UI language to the API `mode` query parameter (omit for both). */
export function searchLanguageToMode(language: SearchLanguage): "english" | "latin" | undefined {
  if (language === "english") return "english";
  if (language === "latin") return "latin";
  return undefined;
}
/** Part-of-speech groups for English or Latin search (mirrors the API `pos` parameter). */
export type PartOfSpeechFilter =
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "pronoun"
  | "preposition"
  | "conjunction"
  | "interjection"
  | "numeral"
  | "other";

export const PART_OF_SPEECH_OPTIONS: ReadonlyArray<{ value: PartOfSpeechFilter; label: string }> = [
  { value: "noun", label: "Noun" },
  { value: "verb", label: "Verb" },
  { value: "adjective", label: "Adjective" },
  { value: "adverb", label: "Adverb" },
  { value: "pronoun", label: "Pronoun" },
  { value: "preposition", label: "Preposition" },
  { value: "conjunction", label: "Conjunction" },
  { value: "interjection", label: "Interjection" },
  { value: "numeral", label: "Numeral" },
  { value: "other", label: "Other" },
];

const PART_OF_SPEECH_VALUES = new Set<string>(PART_OF_SPEECH_OPTIONS.map((option) => option.value));

/** Keeps known values in display order, without duplicates. */
export function normalizePartsOfSpeech(values: readonly unknown[]): PartOfSpeechFilter[] {
  const chosen = new Set(values.filter((value) => typeof value === "string" && PART_OF_SPEECH_VALUES.has(value)));
  return PART_OF_SPEECH_OPTIONS.map((option) => option.value).filter((value) => chosen.has(value));
}

/** The part-of-speech filter applies to English or Latin search, not to "both". */
export function supportsPartOfSpeechFilter(language: SearchLanguage): boolean {
  return language === "english" || language === "latin";
}

/**
 * Value for the API `pos` parameter: only sent for English or Latin search, and omitted
 * when nothing (or everything) is selected, since both mean "no filter".
 */
export function partsOfSpeechParam(
  language: SearchLanguage,
  values: readonly PartOfSpeechFilter[],
): string | undefined {
  if (!supportsPartOfSpeechFilter(language)) return undefined;
  const normalized = normalizePartsOfSpeech(values);
  if (normalized.length === 0 || normalized.length === PART_OF_SPEECH_OPTIONS.length) return undefined;
  return normalized.join(",");
}

/** Advanced search choices: language plus the part-of-speech filter. */
export type SearchOptions = {
  language: SearchLanguage;
  partsOfSpeech: PartOfSpeechFilter[];
};

const SAVED_OPTIONS_KEY = "dict-search-options";
/** Keys from when every change was written to storage; dropped so old choices do not count as saved. */
const LEGACY_KEYS = ["dict-search-language", "dict-search-parts-of-speech"];

/**
 * Unsaved choices made in the advanced panel. Kept in memory only, so they survive moving between
 * search results and word pages but not a page load. The app clears them when the reader leaves
 * the search flow for another page.
 */
let workingOptions: SearchOptions | null = null;

function storage(): Storage | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

export function defaultSearchOptions(): SearchOptions {
  return { language: defaultSearchLanguage(), partsOfSpeech: [] };
}

function copyOptions(options: SearchOptions): SearchOptions {
  return { language: options.language, partsOfSpeech: normalizePartsOfSpeech(options.partsOfSpeech) };
}

export function sameSearchOptions(a: SearchOptions, b: SearchOptions): boolean {
  if (a.language !== b.language) return false;
  const left = partsOfSpeechParam(a.language, a.partsOfSpeech) ?? "";
  const right = partsOfSpeechParam(b.language, b.partsOfSpeech) ?? "";
  return left === right;
}

export function isDefaultSearchOptions(options: SearchOptions): boolean {
  return sameSearchOptions(options, defaultSearchOptions());
}

function parseOptions(raw: string | null): SearchOptions | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const { language, partsOfSpeech } = parsed as Record<string, unknown>;
    if (language !== "both" && language !== "english" && language !== "latin") return null;
    return { language, partsOfSpeech: Array.isArray(partsOfSpeech) ? normalizePartsOfSpeech(partsOfSpeech) : [] };
  } catch {
    return null;
  }
}

/** Options the reader saved for this browser session, or null when nothing is saved. */
export function loadSavedSearchOptions(): SearchOptions | null {
  const store = storage();
  if (!store) return null;
  try {
    for (const key of LEGACY_KEYS) store.removeItem(key);
    return parseOptions(store.getItem(SAVED_OPTIONS_KEY));
  } catch {
    return null;
  }
}

export function saveSearchOptions(options: SearchOptions): void {
  try {
    storage()?.setItem(SAVED_OPTIONS_KEY, JSON.stringify(copyOptions(options)));
  } catch {
    /* quota or private mode */
  }
}

export function clearSavedSearchOptions(): void {
  try {
    storage()?.removeItem(SAVED_OPTIONS_KEY);
  } catch {
    /* private mode */
  }
}

/** Options a search bar should start with: unsaved choices in progress, else saved ones, else defaults. */
export function loadSearchOptions(): SearchOptions {
  if (workingOptions) return copyOptions(workingOptions);
  return loadSavedSearchOptions() ?? defaultSearchOptions();
}

/** Remember the current (possibly unsaved) choices while the reader stays in the search flow. */
export function setWorkingSearchOptions(options: SearchOptions): void {
  workingOptions = copyOptions(options);
}

/** Forget unsaved choices; the next search bar falls back to saved options or defaults. */
export function clearWorkingSearchOptions(): void {
  workingOptions = null;
}
