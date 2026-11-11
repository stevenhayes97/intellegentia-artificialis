import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { properNameKind } from "./dictionary/proper-name.ts";

describe("properNameKind", () => {
  it("marks capitalized noun keys as proper nouns", () => {
    assert.equal(properNameKind("Roma", "noun"), "proper_noun");
    assert.equal(properNameKind("Caesar", "noun"), "proper_noun");
    assert.equal(properNameKind("Pulcher2", "noun"), "proper_noun");
  });

  it("marks capitalized adjective keys as proper adjectives", () => {
    assert.equal(properNameKind("Achaeus2", "adjective"), "proper_adjective");
  });

  it("ignores common lemmas", () => {
    assert.equal(properNameKind("puella", "noun"), null);
    assert.equal(properNameKind("bonus", "adjective"), null);
    assert.equal(properNameKind("amo", "verb"), null);
  });
});
