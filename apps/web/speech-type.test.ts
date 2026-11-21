import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WordMatch } from "./src/api.ts";
import {
  formatConjugationRoman,
  principalWithoutConjugation,
  formatDeclensionRoman,
  formatSpeechType,
} from "./src/speech-type.ts";

function match(partial: Partial<WordMatch> & Pick<WordMatch, "key" | "headword" | "class">): WordMatch {
  return {
    partOfSpeech: null,
    gloss: null,
    gender: null,
    declension: null,
    conjugation: null,
    properNameKind: null,
    ...partial,
  };
}

describe("formatDeclensionRoman", () => {
  it("maps noun declensions to Roman numerals", () => {
    assert.equal(formatDeclensionRoman("noun", 1), "I");
    assert.equal(formatDeclensionRoman("noun", 5), "V");
  });

  it("shows adjective declensions 1 and 2 as I/II", () => {
    assert.equal(formatDeclensionRoman("adjective", 1), "I/II");
    assert.equal(formatDeclensionRoman("adjective", 2), "I/II");
    assert.equal(formatDeclensionRoman("adjective", 3), "III");
  });
});

describe("formatConjugationRoman", () => {
  it("maps conjugations to Roman numerals", () => {
    assert.equal(formatConjugationRoman(1), "I");
    assert.equal(formatConjugationRoman(4), "IV");
  });
});

describe("formatSpeechType", () => {
  it("labels capitalized names as proper nouns with declension", () => {
    assert.equal(
      formatSpeechType(
        match({
          key: "Roma",
          headword: "Roma",
          class: "noun",
          gender: "F",
          declension: 1,
          properNameKind: "proper_noun",
        }),
      ),
      "proper noun · feminine (I)",
    );
  });

  it("adds declension in Roman numerals for nouns", () => {
    assert.equal(
      formatSpeechType(
        match({ key: "puella", headword: "puella", class: "noun", gender: "F", declension: 1 }),
      ),
      "noun · feminine (I)",
    );
    assert.equal(
      formatSpeechType(
        match({ key: "corpus", headword: "corpus", class: "noun", gender: "N", declension: 3 }),
      ),
      "noun · neuter (III)",
    );
  });

  it("shows gender for nouns without declension", () => {
    assert.equal(
      formatSpeechType(match({ key: "manus", headword: "manus", class: "noun", gender: "F", partOfSpeech: "noun" })),
      "noun · feminine",
    );
  });

  it("shows first/second-declension adjectives as I/II", () => {
    assert.equal(
      formatSpeechType(match({ key: "bonus", headword: "bonus", class: "adjective", declension: 1 })),
      "adjective (I/II)",
    );
    assert.equal(
      formatSpeechType(match({ key: "fortis", headword: "fortis", class: "adjective", declension: 3 })),
      "adjective (III)",
    );
  });

  it("adds conjugation in Roman numerals for verbs", () => {
    assert.equal(
      formatSpeechType(
        match({ key: "audio", headword: "audio", class: "verb", conjugation: 4, declension: null }),
      ),
      "verb (IV)",
    );
  });

  it("leaves the label plain when no paradigm number is known", () => {
    assert.equal(
      formatSpeechType(match({ key: "manus", headword: "manus", class: "noun", partOfSpeech: "noun" })),
      "noun",
    );
  });

  it("labels adverbs from part of speech", () => {
    assert.equal(
      formatSpeechType(
        match({
          key: "bene",
          headword: "bene",
          class: "other",
          partOfSpeech: "adverb",
        }),
      ),
      "adverb",
    );
  });

  it("shows the part of speech for words outside noun, verb and adjective", () => {
    for (const label of ["conjunction", "preposition", "pronoun", "participial adjective", "prefix"]) {
      assert.equal(
        formatSpeechType(match({ key: "x", headword: "x", class: "other", partOfSpeech: label })),
        label,
      );
    }
  });

  it("shows a dash, never 'other', when the part of speech is unknown", () => {
    assert.equal(formatSpeechType(match({ key: "x", headword: "x", class: "other" })), "—");
  });
});

describe("principalWithoutConjugation", () => {
  it("drops the trailing conjugation digit when the numeral is shown", () => {
    assert.equal(principalWithoutConjugation("ămo, āvi, ātum, 1", "I"), "ămo, āvi, ātum");
    assert.equal(principalWithoutConjugation("audĭo, īvi or ii, itum, 4", "IV"), "audĭo, īvi or ii, itum");
  });

  it("keeps the digit when there is no numeral, and leaves other principal parts alone", () => {
    assert.equal(principalWithoutConjugation("ămo, āvi, ātum, 1", null), "ămo, āvi, ātum, 1");
    assert.equal(principalWithoutConjugation("pŭella, ae", "I"), "pŭella, ae");
  });
});
