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