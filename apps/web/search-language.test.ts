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
  it("defaults to both", () => {
    assert.equal(defaultSearchLanguage(), "both");
  });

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
  it("normalizes to known values in display order", () => {
    assert.deepEqual(normalizePartsOfSpeech(["verb", "noun", "verb", "gerund", 3]), ["noun", "verb"]);
  });

  it("is only sent for English or Latin search with a partial selection", () => {
    assert.equal(partsOfSpeechParam("english", ["verb", "noun"]), "noun,verb");
    assert.equal(partsOfSpeechParam("latin", ["noun"]), "noun");
    assert.equal(partsOfSpeechParam("english", []), undefined);
    assert.equal(partsOfSpeechParam("both", ["noun"]), undefined);
    assert.equal(
      partsOfSpeechParam("english", [
        "noun", "verb", "adjective", "adverb", "pronoun",
        "preposition", "conjunction", "interjection", "numeral", "other",
      ]),
      undefined,
    );
  });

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

  it("starts from defaults when nothing is saved or in progress", () => {
    assert.deepEqual(loadSearchOptions(), { language: "both", partsOfSpeech: [] });
    assert.equal(loadSavedSearchOptions(), null);
  });

  it("keeps unsaved choices in memory until cleared", () => {
    setWorkingSearchOptions({ language: "latin", partsOfSpeech: ["verb"] });
    assert.deepEqual(loadSearchOptions(), { language: "latin", partsOfSpeech: ["verb"] });
    assert.equal(loadSavedSearchOptions(), null);
    clearWorkingSearchOptions();
    assert.deepEqual(loadSearchOptions(), { language: "both", partsOfSpeech: [] });
  });

  it("falls back to saved choices after unsaved ones are cleared", () => {
    saveSearchOptions({ language: "english", partsOfSpeech: ["noun"] });
    setWorkingSearchOptions({ language: "latin", partsOfSpeech: [] });
    assert.equal(loadSearchOptions().language, "latin");
    clearWorkingSearchOptions();
    assert.deepEqual(loadSearchOptions(), { language: "english", partsOfSpeech: ["noun"] });
    clearSavedSearchOptions();
    assert.deepEqual(loadSearchOptions(), { language: "both", partsOfSpeech: [] });
  });

  it("ignores the old auto-saved keys", () => {
    sessionStorage.setItem("dict-search-language", "latin");
    sessionStorage.setItem("dict-search-parts-of-speech", JSON.stringify(["verb"]));
    assert.deepEqual(loadSearchOptions(), { language: "both", partsOfSpeech: [] });
    assert.equal(sessionStorage.getItem("dict-search-language"), null);
  });

  it("compares options by their effect on the search", () => {
    assert.equal(sameSearchOptions({ language: "both", partsOfSpeech: ["noun"] }, { language: "both", partsOfSpeech: [] }), true);
    assert.equal(sameSearchOptions({ language: "latin", partsOfSpeech: ["noun"] }, { language: "latin", partsOfSpeech: [] }), false);
    assert.equal(isDefaultSearchOptions({ language: "both", partsOfSpeech: [] }), true);
    assert.equal(isDefaultSearchOptions({ language: "english", partsOfSpeech: [] }), false);
  });
});
