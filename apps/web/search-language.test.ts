import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { searchQuerySuffix } from "./src/api.ts";
import {
  clearSavedSearchOptions,
  clearWorkingSearchOptions,
  defaultSearchLanguage,
  isDefaultSearchOptions,
  loadSavedSearchOptions,
  loadSearchOptions,
  sameSearchOptions,
  saveSearchOptions,
  setWorkingSearchOptions,
  normalizePartsOfSpeech,
  partsOfSpeechParam,
  searchLanguageToMode,
  type SearchLanguage,
} from "./src/search-language.ts";

describe("search language", () => {
  // Checks that the search language defaults to both.
  // Most students do not know which language a word is in when they type it, so searching both is the safe default.
  it("defaults to both", () => {
    assert.equal(defaultSearchLanguage(), "both");
  });

  // Checks that the UI language both maps to no API mode, while english and latin map to their own modes.
  // The API treats a missing mode as the combined search, so sending nothing is how both is expressed.
  it("maps UI language to API mode", () => {
    const cases: Array<[SearchLanguage, "english" | "latin" | undefined]> = [
      ["both", undefined],
      ["english", "english"],
      ["latin", "latin"],
    ];
    for (const [language, mode] of cases) {
      assert.equal(searchLanguageToMode(language), mode, language);
    }
  });
});

describe("part-of-speech filter", () => {
  // Checks that the part-of-speech list is cleaned to known values, without duplicates, in display order.
  // Saved or linked filters may hold old or invalid values, and the order keeps the query string stable.
  it("normalizes to known values in display order", () => {
    assert.deepEqual(normalizePartsOfSpeech(["verb", "noun", "verb", "gerund", 3]), ["noun", "verb"]);
  });

  // Checks that the filter is only sent for English or Latin search with a partial selection, not when it is empty, when searching both, or when every type is selected.
  // Sending a filter that changes nothing would make cache keys and URLs differ for the same search.
  it("is only sent for English or Latin search with a partial selection", () => {
    assert.equal(partsOfSpeechParam("english", ["verb", "noun"]), "noun,verb");
    assert.equal(partsOfSpeechParam("latin", ["noun"]), "noun");
    assert.equal(partsOfSpeechParam("english", []), undefined);
    assert.equal(partsOfSpeechParam("both", ["noun"]), undefined);
    assert.equal(
      partsOfSpeechParam("english", [
        "noun",
        "verb",
        "adjective",
        "adverb",
        "pronoun",
        "preposition",
        "conjunction",
        "interjection",
        "numeral",
        "other",
      ]),
      undefined,
    );
  });

  // Checks that the filter is added to the search query string as pos for English and Latin search, and left out for both.
  // The API reads pos only for those modes, and the URL must reflect the student's choice.
  it("adds pos to the search query string", () => {
    assert.equal(searchQuerySuffix("love", "english", ["noun"]), "?q=love&mode=english&pos=noun");
    assert.equal(searchQuerySuffix("amo", "latin", ["verb"]), "?q=amo&mode=latin&pos=verb");
    assert.equal(searchQuerySuffix("love", "both", ["noun"]), "?q=love");
  });
});

class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}

describe("advanced search options", () => {
  beforeEach(() => {
    (globalThis as { sessionStorage?: unknown }).sessionStorage = new MemoryStorage();
    clearWorkingSearchOptions();
  });

  // Checks that options start from defaults when nothing is saved or being edited.
  // A new visitor should get the normal search, not leftovers from someone else's session.
  it("starts from defaults when nothing is saved or in progress", () => {
    assert.deepEqual(loadSearchOptions(), { language: "both", partsOfSpeech: [] });
    assert.equal(loadSavedSearchOptions(), null);
  });

  // Checks that unsaved choices are kept in memory and dropped when cleared, without being saved.
  // Students can try options without changing their saved defaults.
  it("keeps unsaved choices in memory until cleared", () => {
    setWorkingSearchOptions({ language: "latin", partsOfSpeech: ["verb"] });
    assert.deepEqual(loadSearchOptions(), { language: "latin", partsOfSpeech: ["verb"] });
    assert.equal(loadSavedSearchOptions(), null);
    clearWorkingSearchOptions();
    assert.deepEqual(loadSearchOptions(), { language: "both", partsOfSpeech: [] });
  });

  // Checks that saved choices are used once unsaved ones are cleared, and that clearing the saved ones returns to defaults.
  // Saved options should be the fallback, and the student must be able to reset them.
  it("falls back to saved choices after unsaved ones are cleared", () => {
    saveSearchOptions({ language: "english", partsOfSpeech: ["noun"] });
    setWorkingSearchOptions({ language: "latin", partsOfSpeech: [] });
    assert.equal(loadSearchOptions().language, "latin");
    clearWorkingSearchOptions();
    assert.deepEqual(loadSearchOptions(), { language: "english", partsOfSpeech: ["noun"] });
    clearSavedSearchOptions();
    assert.deepEqual(loadSearchOptions(), { language: "both", partsOfSpeech: [] });
  });

  // Checks that the old auto-saved storage keys are ignored and removed.
  // Earlier versions saved options automatically, and those leftovers must not override the new explicit save.
  it("ignores the old auto-saved keys", () => {
    sessionStorage.setItem("dict-search-language", "latin");
    sessionStorage.setItem("dict-search-parts-of-speech", JSON.stringify(["verb"]));
    assert.deepEqual(loadSearchOptions(), { language: "both", partsOfSpeech: [] });
    assert.equal(sessionStorage.getItem("dict-search-language"), null);
  });

  // Checks that options are compared by their effect on the search (a filter does not matter when searching both), and that defaults are recognized.
  // The UI uses this to decide whether to show a reset button or rerun a search.
  it("compares options by their effect on the search", () => {
    assert.equal(
      sameSearchOptions({ language: "both", partsOfSpeech: ["noun"] }, { language: "both", partsOfSpeech: [] }),
      true,
    );
    assert.equal(
      sameSearchOptions({ language: "latin", partsOfSpeech: ["noun"] }, { language: "latin", partsOfSpeech: [] }),
      false,
    );
    assert.equal(isDefaultSearchOptions({ language: "both", partsOfSpeech: [] }), true);
    assert.equal(isDefaultSearchOptions({ language: "english", partsOfSpeech: [] }), false);
  });
});
