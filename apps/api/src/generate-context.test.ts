import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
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
