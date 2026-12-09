import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lookupCurated } from "./dictionary/curated-lookup.ts";

describe("lookupCurated", () => {
  it("returns curated glosses for an inflected Latin form", () => {
    const result = lookupCurated("puellam");
    assert.equal(result.ok, true);
    assert.equal(result.query, "puellam");
    assert.equal(result.stopword, false);
    assert.ok(result.word);
    assert.equal(result.word.key, "puella");
    assert.ok(result.word.definitions.length > 0);
    assert.equal(result.word.definitions[0]?.rank, 1);
    assert.ok(result.matches.length > 0);
  });

  it("returns null when the query is empty", () => {
    const result = lookupCurated("  ");
    assert.equal(result.word, null);
    assert.deepEqual(result.matches, []);
  });

  it("returns null when nothing in the dictionary matches", () => {
    const result = lookupCurated("zznotaword");
    assert.equal(result.word, null);
  });

  it("resolves english mode girl to a girl lemma", () => {
    const result = lookupCurated("girl", { mode: "english" });
    assert.equal(result.stopword, false);
    assert.ok(result.word);
    assert.ok(["puella", "puera"].includes(result.word.key));
    assert.ok(result.matches.some((match) => match.key === "puella"));
  });

  it("marks English words with no Latin counterpart as stopwords", () => {
    const result = lookupCurated("the", { mode: "english" });
    assert.equal(result.stopword, true);
    assert.equal(result.word, null);
    assert.deepEqual(result.matches, []);
  });

  it("offers ille and qui for that, in english and dictionary mode", () => {
    for (const mode of ["english", "dictionary"] as const) {
      const result = lookupCurated("that", { mode });
      assert.equal(result.stopword, false, mode);
      assert.equal(result.word?.key, "ille", mode);
      const keys = result.matches.map((match) => match.key);
      assert.ok(keys.includes("ille") && keys.includes("qui1"), `${mode}: ${keys.join(",")}`);
    }
  });

  it("prefers a lemma from Latin context", () => {
    const result = lookupCurated("girl", {
      mode: "english",
      contextLatin: "Puella in horto ambulat.",
    });
    assert.ok(result.word);
    assert.equal(result.word.key, "puella");
  });
});