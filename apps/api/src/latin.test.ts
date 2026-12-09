import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  displayHeadword,
  displayLatin,
  foldLatin,
  formatLatin,
  ijKeyVariants,
  latinLetterformFromQuery,
  lemmaFromKey,
  normalizeSearch,
} from "./dictionary/latin.ts";

describe("foldLatin", () => {
  // Checks that folding treats J and I as the same letter and lowercases (ejus and eius both become eius).
  // Lewis & Short spells with J while students type I, and both must find the same word.
  it("treats J and I as the same letter", () => {
    assert.equal(foldLatin("ejus"), foldLatin("eius"));
    assert.equal(foldLatin("Ejus"), "eius");
  });
});

describe("displayLatin", () => {
  // Checks that the display form shows classical I in place of the dictionary's J (eius, Iupiter).
  // The site uses classical spelling by default, which is what students see in modern textbooks.
  it("shows classical I for Lewis & Short J", () => {
    assert.equal(displayLatin("ejus"), "eius");
    assert.equal(displayLatin("Jupiter"), "Iupiter");
  });
});

describe("formatLatin", () => {
  // Checks that with the j letterform the dictionary's J spelling is kept (ejus, Jupiter).
  // Some students and older textbooks use J, and the setting must show the original spelling.
  it("keeps Lewis & Short J when letterform is j", () => {
    assert.equal(formatLatin("ejus", "j"), "ejus");
    assert.equal(formatLatin("Jupiter", "j"), "Jupiter");
  });
});

describe("latinLetterformFromQuery", () => {
  // Checks that the letterform setting defaults to i when missing, i, or given as an array.
  // Classical I is the default spelling, and query strings can arrive as arrays.
  it("defaults to classical I", () => {
    assert.equal(latinLetterformFromQuery(undefined), "i");
    assert.equal(latinLetterformFromQuery("i"), "i");
    assert.equal(latinLetterformFromQuery(["i"]), "i");
  });

  // Checks that the letterform j is accepted in upper or lower case.
  // A capital J in a link must still switch to J spelling.
  it("accepts j case-insensitively", () => {
    assert.equal(latinLetterformFromQuery("j"), "j");
    assert.equal(latinLetterformFromQuery("J"), "j");
  });
});

describe("displayHeadword", () => {
  // Checks that a headword key with J is displayed with I.
  // Headwords are the most visible text on a word page and must follow the default spelling.
  it("displays J keys as I", () => {
    assert.equal(displayHeadword("ejus", null), "eius");
  });
});

describe("normalizeSearch", () => {
  // Checks that a search for ejus and a search for eius give the same normalized query.
  // Students must find words whichever spelling they type.
  it("folds J and I to the same query", () => {
    assert.equal(normalizeSearch("ejus"), "eius");
    assert.equal(normalizeSearch("eius"), "eius");
  });

  // Checks that macrons, breves and invisible characters are removed from pasted Latin before searching.
  // Text copied from textbooks or web pages often carries these marks, and they must not stop a match.
  it("strips macrons, breves, and invisible characters from pasted Latin", () => {
    assert.equal(normalizeSearch(" pūella "), "puella");
    assert.equal(normalizeSearch("pŭella"), "puella");
    assert.equal(normalizeSearch("amō"), "amo");
    assert.equal(normalizeSearch("rēgis"), "regis");
    assert.equal(normalizeSearch("pu\u200Bella"), "puella");
  });

  // Checks that compatibility ligatures such as the fi ligature are expanded to plain letters.
  // Text pasted from PDFs often contains ligatures, which would otherwise not match any word.
  it("expands compatibility ligatures", () => {
    assert.equal(normalizeSearch("\uFB01des"), "fides");
  });
});

describe("lemmaFromKey", () => {
  // Checks that the lemma taken from an entry key folds J to I.
  // Lemmas are compared with folded student text, so they must use the same spelling.
  it("folds J in entry keys", () => {
    assert.equal(lemmaFromKey("ejus"), "eius");
  });
});

describe("ijKeyVariants", () => {
  // Checks that a key with one ambiguous i gives both the i and j spelling variants.
  // Looking up a dictionary key needs both spellings, because the database stores the J form.
  it("includes both spellings for a single ambiguous letter", () => {
    assert.deepEqual(new Set(ijKeyVariants("eius")), new Set(["eius", "ejus"]));
  });
});
