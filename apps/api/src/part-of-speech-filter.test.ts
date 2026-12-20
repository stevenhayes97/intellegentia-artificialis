import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parsePartOfSpeechFilters, partOfSpeechFilterGroup } from "./dictionary/part-of-speech.ts";
import { searchForms, suggestWithForms } from "./dictionary/search.ts";
import { secondaryPartOfSpeech } from "./dictionary/secondary-part-of-speech.ts";

describe("parsePartOfSpeechFilters", () => {
  // Checks that part-of-speech filters are read from comma-separated strings and repeated query values, case-insensitively.
  // Browsers and links can send the filter either way, and both must select the same parts of speech.
  it("accepts comma-separated and repeated values", () => {
    assert.deepEqual([...parsePartOfSpeechFilters("noun,Verb")!], ["noun", "verb"]);
    assert.deepEqual([...parsePartOfSpeechFilters(["adjective", "adverb"])!], ["adjective", "adverb"]);
  });

  // Checks that unknown filter values are dropped and that undefined is returned when no valid value remains.
  // An invalid filter should mean no filter, not a search that hides every result.
  it("drops unknown values and returns undefined when nothing is left", () => {
    assert.deepEqual([...parsePartOfSpeechFilters("noun,gerund")!], ["noun"]);
    assert.equal(parsePartOfSpeechFilters("gerund"), undefined);
    assert.equal(parsePartOfSpeechFilters(""), undefined);
    assert.equal(parsePartOfSpeechFilters(undefined), undefined);
  });
});

describe("partOfSpeechFilterGroup", () => {
  // Checks that participles are grouped with verbs, participial adjectives with adjectives, and rare or missing labels with other.
  // The filter offers a small set of groups, so every dictionary label must fall into one of them.
  it("folds participles into verbs and rare labels into other", () => {
    assert.equal(partOfSpeechFilterGroup("participle"), "verb");
    assert.equal(partOfSpeechFilterGroup("participial adjective"), "adjective");
    assert.equal(partOfSpeechFilterGroup("prefix"), "other");
    assert.equal(partOfSpeechFilterGroup(null), "other");
    assert.equal(partOfSpeechFilterGroup("noun"), "noun");
  });
});

describe("English search with a part-of-speech filter", () => {
  // Checks that an English search for love filtered to nouns returns only nouns (amor, not amo), and filtered to verbs puts amo first.
  // Many English words cover both a noun and a verb, and the filter is how a student picks the one they need.
  it("keeps only the selected parts of speech", () => {
    const all = searchForms("love", { mode: "english" }).matches.map((m) => m.key);
    assert.ok(all.includes("amo") && all.includes("amor"));

    const nouns = searchForms("love", { mode: "english", partsOfSpeech: new Set(["noun"]) }).matches;
    assert.ok(nouns.length > 0);
    // Adjectives also used as nouns (aemulus, a rival in love) count as nouns too (db-fixes/0058).
    assert.ok(nouns.every((m) => m.partOfSpeech === "noun" || secondaryPartOfSpeech(m.key) === "noun"));
    assert.ok(nouns.some((m) => m.key === "amor"));
    assert.ok(!nouns.some((m) => m.key === "amo"));

    const verbs = searchForms("love", { mode: "english", partsOfSpeech: new Set(["verb"]) }).matches;
    assert.equal(verbs[0]?.key, "amo");
    assert.ok(verbs.every((m) => m.partOfSpeech === "verb"));
  });
});

describe("Latin search with a part-of-speech filter", () => {
  // Checks that a Latin search for amor, which is both a noun and a passive form of amo, can be filtered to nouns or verbs.
  // Inflected forms often match several lemmas, and the filter must apply to those form matches too.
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

  // Checks that type-ahead suggestions for am filtered to adjectives return only adjectives.
  // The filter must be applied before the suggestion list is cut to one page, or filtered suggestions would often be empty.
  it("filters type-ahead prefix suggestions beyond the first page", () => {
    const adjectives = suggestWithForms("am", {
      mode: "latin",
      partsOfSpeech: new Set(["adjective"]),
    }).matches;
    assert.ok(adjectives.length > 0);
    assert.ok(adjectives.every((m) => m.partOfSpeech === "adjective" || m.partOfSpeech === "participial adjective"));
  });
});
