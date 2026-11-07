import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import { partOfSpeechLabel } from "./dictionary/part-of-speech.ts";

const entryByKey = dictionaryDb.prepare(
  "SELECT entry_key, part_of_speech, main_notes FROM entries WHERE entry_key = ?",
);

function labelOf(key: string) {
  const row = entryByKey.get(key) as
    | { entry_key: string; part_of_speech: string | null; main_notes: string | null }
    | undefined;
  assert.ok(row, `missing entry ${key}`);
  return partOfSpeechLabel(row);
}

describe("partOfSpeechLabel", () => {
  it("keeps noun, verb and adjective", () => {
    assert.equal(labelOf("puella"), "noun");
    assert.equal(labelOf("amo"), "verb");
    assert.equal(labelOf("bonus"), "adjective");
  });

  it("names the words that are not nouns, verbs or adjectives", () => {
    assert.equal(labelOf("et"), "conjunction");
    assert.equal(labelOf("ad"), "preposition");
    assert.equal(labelOf("ipse"), "pronoun");
    assert.equal(labelOf("centum"), "numeral");
    assert.equal(labelOf("eheu"), "interjection");
    assert.equal(labelOf("adhuc"), "adverb");
    assert.equal(labelOf("praeditus"), "participle");
  });

  it("reads the first of the concatenated Lewis & Short labels", () => {
    assert.equal(labelOf("coram"), "adverb"); // adv.prep.
    assert.equal(labelOf("intra"), "adverb"); // adv.prep.prep.
    assert.equal(labelOf("apud"), "preposition"); // prep.adj.
    assert.equal(labelOf("altus1"), "participial adjective"); // P. a.P. a.P. a.P. a.
    assert.equal(labelOf("consulto2"), "verb"); // v. freq. a.P. a.
  });

  it("labels verbs the converter filed under a derived word's label (fix 0017)", () => {
    assert.equal(labelOf("nescio"), "verb"); // was adverb
    assert.equal(labelOf("apto"), "verb"); // was P. a.P. a.
  });

  it("labels adjectives filed under their adverb or substantive (fix 0018)", () => {
    assert.equal(labelOf("primus"), "adjective"); // was prep.adv.adv.
    assert.equal(labelOf("parvulus"), "adjective"); // was adverb
    assert.equal(labelOf("ullus"), "adjective"); // was Subst.
    assert.equal(labelOf("colligo1"), "verb"); // was prep.P. a.
    assert.equal(labelOf("ollus"), "pronoun"); // left alone
  });

  it("does not read a citation number as a conjugation", () => {
    assert.equal(labelOf("tempestivo"), "adverb"); // "=tempestive, Plaut. Truc. 1, 1"
  });

  it("labels prefixes and particles", () => {
    assert.equal(labelOf("re1"), "prefix");
    assert.equal(labelOf("ne2"), "particle");
    assert.equal(labelOf("pte"), "suffix");
  });

  it("returns null when the dictionary gives no part of speech", () => {
    assert.equal(partOfSpeechLabel({ entry_key: "x", part_of_speech: null, main_notes: null }), null);
  });
});
