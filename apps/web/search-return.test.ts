import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  clearSearchReturn,
  consumeSearchReturnPending,
  markSearchReturn,
  readSearchReturn,
  searchReturnHash,
} from "./src/search-return.ts";

describe("search return", () => {
  beforeEach(() => {
    clearSearchReturn();
  });

  // Checks that a stored search query can be read back and turned into the #search hash.
  // This is how the word page offers a way back to the results the student came from.
  it("stores and reads the query", () => {
    markSearchReturn("puella");
    assert.equal(readSearchReturn(), "puella");
    assert.equal(searchReturnHash(), "#search/puella");
  });

  // Checks that clearing removes the stored query and the hash.
  // A stale query would send the student back to an old search.
  it("clears stored query", () => {
    markSearchReturn("rex");
    clearSearchReturn();
    assert.equal(readSearchReturn(), null);
    assert.equal(searchReturnHash(), null);
  });

  // Checks that the pending flag is consumed only once, while the query itself stays readable.
  // The back link should appear only on the first word page opened from the results, not on every later page.
  it("consumes pending only once", () => {
    markSearchReturn("canis");
    assert.equal(consumeSearchReturnPending(), true);
    assert.equal(consumeSearchReturnPending(), false);
    assert.equal(readSearchReturn(), "canis");
  });
});
