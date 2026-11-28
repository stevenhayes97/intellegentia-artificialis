const STORAGE_KEY = "dict-search-language";

export type SearchLanguage = "both" | "english" | "latin";

export const SEARCH_LANGUAGE_OPTIONS: ReadonlyArray<{ value: SearchLanguage; label: string }> = [
  { value: "both", label: "Both" },
  { value: "english", label: "English" },
  { value: "latin", label: "Latin" },
];

export function defaultSearchLanguage(): SearchLanguage {
  return "both";
}

export function loadSearchLanguage(): SearchLanguage {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw === "english" || raw === "latin" || raw === "both") return raw;
  } catch {
    /* private mode */
  }
  return defaultSearchLanguage();
}

export function saveSearchLanguage(language: SearchLanguage): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, language);
  } catch {
    /* private mode */
  }
}

/** Maps UI language to the API `mode` query parameter (omit for both). */
export function searchLanguageToMode(language: SearchLanguage): "english" | "latin" | undefined {
  if (language === "english") return "english";
  if (language === "latin") return "latin";
  return undefined;
}
const PART_OF_SPEECH_STORAGE_KEY = "dict-search-parts-of-speech";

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

export function loadPartsOfSpeech(): PartOfSpeechFilter[] {
  try {
    const raw = sessionStorage.getItem(PART_OF_SPEECH_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return normalizePartsOfSpeech(parsed);
    }
  } catch {
    /* private mode or bad JSON */
  }
  return [];
}

export function savePartsOfSpeech(values: readonly PartOfSpeechFilter[]): void {
  try {
    sessionStorage.setItem(PART_OF_SPEECH_STORAGE_KEY, JSON.stringify(values));
  } catch {
    /* private mode */
  }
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
