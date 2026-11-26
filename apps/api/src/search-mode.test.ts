import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSearchMode } from "./endpoints/search-mode.ts";

describe("parseSearchMode", () => {
  it("accepts latin, english, dictionary, and both", () => {
    assert.equal(parseSearchMode("latin"), "latin");
    assert.equal(parseSearchMode("ENGLISH"), "english");
    assert.equal(parseSearchMode("dictionary"), "dictionary");
    assert.equal(parseSearchMode("both"), "dictionary");
  });

  it("ignores unknown values", () => {
    assert.equal(parseSearchMode("french"), undefined);
    assert.equal(parseSearchMode(""), undefined);
    assert.equal(parseSearchMode(undefined), undefined);
  });
});