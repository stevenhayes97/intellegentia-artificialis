import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prepositionSpellingGuide } from "./src/preposition-spelling.ts";

describe("prepositionSpellingGuide", () => {
  // Checks that the guide for ab shows a before a consonant and ab before a vowel, with examples and a note about abs.
  // Students see a, ab and abs in texts and need to know they are the same word.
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

  // Checks that the guide for ex shows ex before a vowel and e before a consonant, with examples.
  // Students meet both e and ex and may think they are different words.
  it("documents ex vowel and consonant forms", () => {
    const guide = prepositionSpellingGuide("ex");
    assert.ok(guide);
    assert.equal(guide.rows[0]?.form, "ex");
    assert.equal(guide.rows[1]?.form, "e");
    assert.match(guide.rows[0]?.exampleLatin ?? "", /ex urbe/);
    assert.match(guide.rows[1]?.exampleLatin ?? "", /e Gallia/);
  });

  // Checks that other words, including the preposition ad, get no spelling guide.
  // The guide only applies to prepositions whose spelling changes, and an empty one would clutter the page.
  it("returns null for unrelated entries", () => {
    assert.equal(prepositionSpellingGuide("puella"), null);
    assert.equal(prepositionSpellingGuide("ad"), null);
  });
});
