import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  defaultSearchLanguage,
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