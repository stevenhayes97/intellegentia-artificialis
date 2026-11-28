import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { searchQuerySuffix } from "./src/api.ts";
import {
  defaultSearchLanguage,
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
