import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lookupCurated } from "./dictionary/curated-lookup.ts";

describe("lookupCurated", () => {
  it("returns curated glosses for an inflected Latin form", () => {
    const result = lookupCurated("puellam");
    assert.equal(result.ok, true);
    assert.equal(result.query, "puellam");
    assert.ok(result.word);
    assert.equal(result.word.key, "puella");
    assert.ok(result.word.definitions.length > 0);
    assert.equal(result.word.definitions[0]?.rank, 1);
  });

  it("returns null when the query is empty", () => {
    const result = lookupCurated("  ");
    assert.equal(result.word, null);
  });

  it("returns null when nothing in the dictionary matches", () => {
    const result = lookupCurated("zznotaword");
    assert.equal(result.word, null);
  });
});
