import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prepositionSpellingGuide } from "./src/preposition-spelling.ts";

describe("prepositionSpellingGuide", () => {
  it("documents ab vowel and consonant forms", () => {
    const guide = prepositionSpellingGuide("ab");
    assert.ok(guide);
    assert.equal(guide.rows.length, 2);
    assert.equal(guide.rows[0]?.context, "Before a consonant");
    assert.equal(guide.rows[0]?.form, "a");
    assert.equal(guide.rows[1]?.form, "ab");
    assert.match(guide.rows[0]?.exampleLatin ?? "", /a patre/);
    assert.match(guide.rows[1]?.exampleLatin ?? "", /ab urbe/);
    assert.match(guide.extraNote ?? "", /abs/);
  });

  it("documents ex vowel and consonant forms", () => {
    const guide = prepositionSpellingGuide("ex");
    assert.ok(guide);
    assert.equal(guide.rows[0]?.form, "ex");
    assert.equal(guide.rows[1]?.form, "e");
    assert.match(guide.rows[0]?.exampleLatin ?? "", /ex urbe/);
    assert.match(guide.rows[1]?.exampleLatin ?? "", /e Gallia/);
  });

  it("returns null for unrelated entries", () => {
    assert.equal(prepositionSpellingGuide("puella"), null);
    assert.equal(prepositionSpellingGuide("ad"), null);
  });
});