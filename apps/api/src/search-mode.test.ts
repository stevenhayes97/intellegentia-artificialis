import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSearchMode } from "./endpoints/search-mode.ts";

describe("parseSearchMode", () => {
  // Checks that the search mode parser accepts latin, english and dictionary in any case, and maps the old value both to dictionary.
  // The web app and old links send these values, and both must keep working after it was renamed to dictionary.
  it("accepts latin, english, dictionary, and both", () => {
    assert.equal(parseSearchMode("latin"), "latin");
    assert.equal(parseSearchMode("ENGLISH"), "english");
    assert.equal(parseSearchMode("dictionary"), "dictionary");
    assert.equal(parseSearchMode("both"), "dictionary");
  });

  // Checks that unknown, empty or missing modes give undefined.
  // The search endpoint must fall back to its default mode instead of passing an invalid value to the dictionary search.
  it("ignores unknown values", () => {
    assert.equal(parseSearchMode("french"), undefined);
    assert.equal(parseSearchMode(""), undefined);
    assert.equal(parseSearchMode(undefined), undefined);
  });
});
