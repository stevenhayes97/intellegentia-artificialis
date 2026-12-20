import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WordMatch } from "./src/api.ts";
import {
  formatConjugationRoman,
  principalWithoutConjugation,
  formatDeclensionRoman,
  formatSpeechType,
  wordMetaParts,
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
  // Checks that noun declensions 1 to 5 are shown as Roman numerals I to V.
  // Declensions are written in Roman numerals across the site, matching how textbooks number them.
  it("maps noun declensions to Roman numerals", () => {
    assert.equal(formatDeclensionRoman("noun", 1), "I");
    assert.equal(formatDeclensionRoman("noun", 5), "V");
  });

  // Checks that first- and second-declension adjectives are shown as I/II, and third-declension ones as III.
  // Adjectives like bonus use both the first and second declensions, so a single number would be misleading.
  it("shows adjective declensions 1 and 2 as I/II", () => {
    assert.equal(formatDeclensionRoman("adjective", 1), "I/II");
    assert.equal(formatDeclensionRoman("adjective", 2), "I/II");
    assert.equal(formatDeclensionRoman("adjective", 3), "III");
  });
});

describe("formatConjugationRoman", () => {
  // Checks that conjugations are shown as Roman numerals.
  // Conjugation numbers should look the same as declension numbers in the UI.
  it("maps conjugations to Roman numerals", () => {
    assert.equal(formatConjugationRoman(1), "I");
    assert.equal(formatConjugationRoman(4), "IV");
  });
});

describe("formatSpeechType", () => {
  // Checks that a proper noun is labelled proper noun with its gender and declension (proper noun · feminine (I)).
  // Students should see that Roma is a name while still getting its grammar.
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

  // Checks that nouns show their gender and declension in Roman numerals.
  // Gender and declension are the two facts a learner needs to decline a noun.
  it("adds declension in Roman numerals for nouns", () => {
    assert.equal(
      formatSpeechType(match({ key: "puella", headword: "puella", class: "noun", gender: "F", declension: 1 })),
      "noun · feminine (I)",
    );
    assert.equal(
      formatSpeechType(match({ key: "corpus", headword: "corpus", class: "noun", gender: "N", declension: 3 })),
      "noun · neuter (III)",
    );
  });

  // Checks that a noun with a gender but no declension still shows the gender.
  // Some entries lack a declension, and the gender is still useful.
  it("shows gender for nouns without declension", () => {
    assert.equal(
      formatSpeechType(match({ key: "manus", headword: "manus", class: "noun", gender: "F", partOfSpeech: "noun" })),
      "noun · feminine",
    );
  });

  // Checks that adjectives show I/II or III in the label.
  // This is the label students see in search results and on word pages.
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

  // Checks that verbs show their conjugation in Roman numerals.
  // The conjugation tells a learner which endings the verb uses.
  it("adds conjugation in Roman numerals for verbs", () => {
    assert.equal(
      formatSpeechType(match({ key: "audio", headword: "audio", class: "verb", conjugation: 4, declension: null })),
      "verb (IV)",
    );
  });

  // Checks that a noun with no gender or declension gets a plain noun label.
  // Missing data must not leave empty brackets or separators in the label.
  it("leaves the label plain when no paradigm number is known", () => {
    assert.equal(
      formatSpeechType(match({ key: "manus", headword: "manus", class: "noun", partOfSpeech: "noun" })),
      "noun",
    );
  });

  // Checks that adverbs are labelled from their part of speech.
  // Words outside the three main classes still need a clear label.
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

  // Checks that conjunctions, prepositions, pronouns, participial adjectives and prefixes show their part of speech.
  // Showing the specific part of speech is more helpful than a generic label.
  it("shows the part of speech for words outside noun, verb and adjective", () => {
    for (const label of ["conjunction", "preposition", "pronoun", "participial adjective", "prefix"]) {
      assert.equal(formatSpeechType(match({ key: "x", headword: "x", class: "other", partOfSpeech: label })), label);
    }
  });

  // Checks that an unknown part of speech is shown as a hyphen, never the word other.
  // Other is an internal grouping, and showing it to students would look like a bug.
  it("shows a dash, never 'other', when the part of speech is unknown", () => {
    assert.equal(formatSpeechType(match({ key: "x", headword: "x", class: "other" })), "-");
  });
});

describe("principalWithoutConjugation", () => {
  // Checks that the trailing conjugation digit is removed from the principal parts when the Roman numeral is shown.
  // The same number would otherwise appear twice in the heading.
  it("drops the trailing conjugation digit when the numeral is shown", () => {
    assert.equal(principalWithoutConjugation("ămo, āvi, ātum, 1", "I"), "ămo, āvi, ātum");
    assert.equal(principalWithoutConjugation("audĭo, īvi or ii, itum, 4", "IV"), "audĭo, īvi or ii, itum");
  });

  // Checks that the digit is kept when there is no numeral, and that principal parts without a digit are unchanged.
  // The conjugation must still appear somewhere, and nouns have no conjugation digit to remove.
  it("keeps the digit when there is no numeral, and leaves other principal parts alone", () => {
    assert.equal(principalWithoutConjugation("ămo, āvi, ātum, 1", null), "ămo, āvi, ātum, 1");
    assert.equal(principalWithoutConjugation("pŭella, ae", "I"), "pŭella, ae");
  });
});

describe("wordMetaParts", () => {
  // Checks the line under a noun headword: part of speech, gender, declension numeral.
  // The word page and the Sentences word lookup both show it, so they must agree.
  it("lists part of speech, gender and declension for a noun", () => {
    assert.deepEqual(
      wordMetaParts(
        match({ key: "rex1", headword: "rex", class: "noun", partOfSpeech: "noun", gender: "M", declension: 3 }),
      ),
      [{ label: "noun" }, { label: "masculine" }, { label: "declension", numeral: "III" }],
    );
  });

  // Checks that a word Latin uses both ways names its other part of speech: senex is a noun, also an adjective.
  // senex used to read "adjective" over the gloss "old man"; the line should show both uses, the main one first.
  it("names the other part of speech of a word used both ways", () => {
    assert.deepEqual(
      wordMetaParts({
        ...match({ key: "senex", headword: "senex", class: "noun", partOfSpeech: "noun", gender: "M", declension: 3 }),
        alsoPartOfSpeech: "adjective",
      }),
      [{ label: "noun (also adjective)" }, { label: "masculine" }, { label: "declension", numeral: "III" }],
    );
  });

  // Checks that a verb shows its conjugation, not a declension or gender.
  it("lists the conjugation for a verb", () => {
    assert.deepEqual(
      wordMetaParts(match({ key: "amo", headword: "amo", class: "verb", partOfSpeech: "verb", conjugation: 1 })),
      [{ label: "verb" }, { label: "conjugation", numeral: "I" }],
    );
  });

  // Checks that first/second-declension adjectives read I/II, as in the search table.
  it("shows I/II for a first/second declension adjective", () => {
    const parts = wordMetaParts(
      match({ key: "assiduus2", headword: "assĭdŭus", class: "adjective", partOfSpeech: "adjective", declension: 1 }),
    );
    assert.equal(parts[0].label, "adjective");
    assert.equal(parts[1].label, "declension");
    assert.match(parts[1].numeral ?? "", /^I\s*\/\s*II$/);
  });

  // Checks that a word with no grammar data (an adverb) gives only its part of speech.
  it("gives only the part of speech when there is no paradigm", () => {
    assert.deepEqual(
      wordMetaParts(match({ key: "semper", headword: "semper", class: "other", partOfSpeech: "adverb" })),
      [{ label: "adverb" }],
    );
  });
});
