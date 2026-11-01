import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  displayHeadword,
  displayLatin,
  foldLatin,
  ijKeyVariants,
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
