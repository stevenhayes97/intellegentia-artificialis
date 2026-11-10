import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  rectifyBilingualFields,
  unknownLatinTokens,
  validateGeneratedSentences,
} from "./generate-context.ts";
import type { Sentence } from "./magister.ts";

describe("unknownLatinTokens", () => {
  it("accepts attested inflected forms", () => {
    assert.deepEqual(unknownLatinTokens("Puella in forum ambulat."), []);
    assert.deepEqual(unknownLatinTokens("In horto canto."), []);
  });

  it("flags invented or malformed forms", () => {
    assert.deepEqual(unknownLatinTokens("Puellax foro ambulat."), ["puellax"]);
    assert.deepEqual(unknownLatinTokens("Puella in forums ambulat."), ["forums"]);
  });

  it("accepts enclitic -que on a declined noun", () => {
    assert.deepEqual(unknownLatinTokens("Puer puellaque in horto ambulant."), []);
  });

  it("accepts enclitic -ne on a verb form", () => {
    assert.deepEqual(unknownLatinTokens("Ambulatne puella in forum?"), []);
  });
});

describe("rectifyBilingualFields", () => {
  it("swaps when Latin→English fields are reversed", () => {
    const fixed = rectifyBilingualFields(
      "The girl walks in the garden.",
      "Puella in horto ambulat.",
      "la",
    );
    assert.equal(fixed.sourceText, "Puella in horto ambulat.");
    assert.equal(fixed.referenceTranslation, "The girl walks in the garden.");
  });

  it("swaps when English→Latin fields are reversed", () => {
    const fixed = rectifyBilingualFields(
      "Puella in horto ambulat.",
      "The girl walks in the garden.",
      "en",
    );
    assert.equal(fixed.sourceText, "The girl walks in the garden.");
    assert.equal(fixed.referenceTranslation, "Puella in horto ambulat.");
  });

  it("leaves correct Latin→English fields alone", () => {
    const sourceText = "Puella in horto ambulat.";
    const referenceTranslation = "The girl walks in the garden.";
    const fixed = rectifyBilingualFields(sourceText, referenceTranslation, "la");
    assert.equal(fixed.sourceText, sourceText);
    assert.equal(fixed.referenceTranslation, referenceTranslation);
  });
});

describe("validateGeneratedSentences", () => {
  const base: Omit<Sentence, "sourceText" | "referenceTranslation" | "sourceLanguage" | "targetLanguage"> = {
    id: "sent_test",
    difficulty: "beginner",
    hints: [],
  };

  it("checks Latin source sentences", () => {
    const issues = validateGeneratedSentences([
      {
        ...base,
        sourceLanguage: "la",
        targetLanguage: "en",
        sourceText: "Puellax ambulat.",
        referenceTranslation: "The girl walks.",
      },
    ]);
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.field, "sourceText");
    assert.deepEqual(issues[0]?.unknownTokens, ["puellax"]);
  });

  it("checks Latin reference translations for English prompts", () => {
    const issues = validateGeneratedSentences([
      {
        ...base,
        sourceLanguage: "en",
        targetLanguage: "la",
        sourceText: "The girl walks.",
        referenceTranslation: "Puella in forums ambulat.",
      },
    ]);
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.field, "referenceTranslation");
    assert.deepEqual(issues[0]?.unknownTokens, ["forums"]);
  });
});
