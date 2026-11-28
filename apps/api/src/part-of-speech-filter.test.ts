import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parsePartOfSpeechFilters,
  partOfSpeechFilterGroup,
} from "./dictionary/part-of-speech.ts";
import { searchForms, suggestWithForms } from "./dictionary/search.ts";

describe("parsePartOfSpeechFilters", () => {
  it("accepts comma-separated and repeated values", () => {
    assert.deepEqual([...parsePartOfSpeechFilters("noun,Verb")!], ["noun", "verb"]);
    assert.deepEqual([...parsePartOfSpeechFilters(["adjective", "adverb"])!], ["adjective", "adverb"]);
  });

  it("drops unknown values and returns undefined when nothing is left", () => {
    assert.deepEqual([...parsePartOfSpeechFilters("noun,gerund")!], ["noun"]);
    assert.equal(parsePartOfSpeechFilters("gerund"), undefined);
    assert.equal(parsePartOfSpeechFilters(""), undefined);
    assert.equal(parsePartOfSpeechFilters(undefined), undefined);
  });
});

describe("partOfSpeechFilterGroup", () => {
  it("folds participles into verbs and rare labels into other", () => {
    assert.equal(partOfSpeechFilterGroup("participle"), "verb");
    assert.equal(partOfSpeechFilterGroup("participial adjective"), "adjective");
    assert.equal(partOfSpeechFilterGroup("prefix"), "other");
    assert.equal(partOfSpeechFilterGroup(null), "other");
    assert.equal(partOfSpeechFilterGroup("noun"), "noun");
  });
});

describe("English search with a part-of-speech filter", () => {
  it("keeps only the selected parts of speech", () => {
    const all = searchForms("love", { mode: "english" }).matches.map((m) => m.key);
    assert.ok(all.includes("amo") && all.includes("amor"));

    const nouns = searchForms("love", { mode: "english", partsOfSpeech: new Set(["noun"]) }).matches;
    assert.ok(nouns.length > 0);
    assert.ok(nouns.every((m) => m.partOfSpeech === "noun"));
    assert.ok(nouns.some((m) => m.key === "amor"));
    assert.ok(!nouns.some((m) => m.key === "amo"));

    const verbs = searchForms("love", { mode: "english", partsOfSpeech: new Set(["verb"]) }).matches;
    assert.equal(verbs[0]?.key, "amo");
    assert.ok(verbs.every((m) => m.partOfSpeech === "verb"));
  });

});

describe("Latin search with a part-of-speech filter", () => {
  it("filters inflected-form matches", () => {
    const all = searchForms("amor", { mode: "latin" }).matches.map((m) => m.key);
    assert.ok(all.includes("amor") && all.includes("amo"));

    const nouns = searchForms("amor", { mode: "latin", partsOfSpeech: new Set(["noun"]) }).matches;
    assert.ok(nouns.some((m) => m.key === "amor"));
    assert.ok(nouns.every((m) => m.partOfSpeech === "noun"));

    const verbs = searchForms("amor", { mode: "latin", partsOfSpeech: new Set(["verb"]) }).matches;
    assert.ok(verbs.some((m) => m.key === "amo"));
    assert.ok(verbs.every((m) => m.partOfSpeech === "verb" || m.partOfSpeech === "participle"));
  });

  it("filters type-ahead prefix suggestions beyond the first page", () => {
    const adjectives = suggestWithForms("am", {
      mode: "latin",
      partsOfSpeech: new Set(["adjective"]),
    }).matches;
    assert.ok(adjectives.length > 0);
    assert.ok(
      adjectives.every((m) => m.partOfSpeech === "adjective" || m.partOfSpeech === "participial adjective"),
    );
  });
});
