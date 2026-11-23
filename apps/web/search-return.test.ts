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

  it("stores and reads the query", () => {
    markSearchReturn("puella");
    assert.equal(readSearchReturn(), "puella");
    assert.equal(searchReturnHash(), "#search/puella");
  });

  it("clears stored query", () => {
    markSearchReturn("rex");
    clearSearchReturn();
    assert.equal(readSearchReturn(), null);
    assert.equal(searchReturnHash(), null);
  });

  it("consumes pending only once", () => {
    markSearchReturn("canis");
    assert.equal(consumeSearchReturnPending(), true);
    assert.equal(consumeSearchReturnPending(), false);
    assert.equal(readSearchReturn(), "canis");
  });
});