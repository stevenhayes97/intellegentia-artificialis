import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { properNameKind } from "./dictionary/proper-name.ts";

describe("properNameKind", () => {
  // Checks that capitalized noun keys (Roma, Caesar, Pulcher2 with a homograph number) are marked as proper nouns.
  // The UI labels proper names differently, and dictionary keys can carry a trailing number that must not break detection.
  it("marks capitalized noun keys as proper nouns", () => {
    assert.equal(properNameKind("Roma", "noun"), "proper_noun");
    assert.equal(properNameKind("Caesar", "noun"), "proper_noun");
    assert.equal(properNameKind("Pulcher2", "noun"), "proper_noun");
  });

  // Checks that a capitalized adjective key (Achaeus2) is marked as a proper adjective.
  // Adjectives derived from names need their own label so they are not shown as proper nouns.
  it("marks capitalized adjective keys as proper adjectives", () => {
    assert.equal(properNameKind("Achaeus2", "adjective"), "proper_adjective");
  });

  // Checks that lowercase lemmas (puella, bonus, amo) get no proper-name label.
  // Ordinary words must not be flagged as names, or the UI would mislabel most of the dictionary.
  it("ignores common lemmas", () => {
    assert.equal(properNameKind("puella", "noun"), null);
    assert.equal(properNameKind("bonus", "adjective"), null);
    assert.equal(properNameKind("amo", "verb"), null);
  });
});
