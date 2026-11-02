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
  it("treats J and I as the same letter", () => {
    assert.equal(foldLatin("ejus"), foldLatin("eius"));
    assert.equal(foldLatin("Ejus"), "eius");
  });
});

describe("displayLatin", () => {
  it("shows classical I for Lewis & Short J", () => {
    assert.equal(displayLatin("ejus"), "eius");
    assert.equal(displayLatin("Jupiter"), "Iupiter");
  });
});

describe("formatLatin", () => {
  it("keeps Lewis & Short J when letterform is j", () => {
    assert.equal(formatLatin("ejus", "j"), "ejus");
    assert.equal(formatLatin("Jupiter", "j"), "Jupiter");
  });
});

describe("latinLetterformFromQuery", () => {
  it("defaults to classical I", () => {
    assert.equal(latinLetterformFromQuery(undefined), "i");
    assert.equal(latinLetterformFromQuery("i"), "i");
    assert.equal(latinLetterformFromQuery(["i"]), "i");
  });

  it("accepts j case-insensitively", () => {
    assert.equal(latinLetterformFromQuery("j"), "j");
    assert.equal(latinLetterformFromQuery("J"), "j");
  });
});

describe("displayHeadword", () => {
  it("displays J keys as I", () => {
    assert.equal(displayHeadword("ejus", null), "eius");
  });
});

describe("normalizeSearch", () => {
  it("folds J and I to the same query", () => {
    assert.equal(normalizeSearch("ejus"), "eius");
    assert.equal(normalizeSearch("eius"), "eius");
  });

  it("strips macrons, breves, and invisible characters from pasted Latin", () => {
    assert.equal(normalizeSearch(" pūella "), "puella");
    assert.equal(normalizeSearch("pŭella"), "puella");
    assert.equal(normalizeSearch("amō"), "amo");
    assert.equal(normalizeSearch("rēgis"), "regis");
    assert.equal(normalizeSearch("pu\u200Bella"), "puella");
  });

  it("expands compatibility ligatures", () => {
    assert.equal(normalizeSearch("\uFB01des"), "fides");
  });
});

describe("lemmaFromKey", () => {
  it("folds J in entry keys", () => {
    assert.equal(lemmaFromKey("ejus"), "eius");
  });
});

describe("ijKeyVariants", () => {
  it("includes both spellings for a single ambiguous letter", () => {
    assert.deepEqual(new Set(ijKeyVariants("eius")), new Set(["eius", "ejus"]));
  });
});
