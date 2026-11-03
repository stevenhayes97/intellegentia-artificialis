import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { joinPassageText, mergeGeneratedPassage } from "./passage.ts";
import type { Sentence } from "./magister.ts";

const base: Omit<Sentence, "sourceText" | "referenceTranslation" | "hints"> = {
  id: "sent_a",
  sourceLanguage: "en",
  targetLanguage: "la",
  difficulty: "beginner",
};

describe("joinPassageText", () => {
  it("joins trimmed sentences with spaces", () => {
    assert.equal(joinPassageText(["One.", " Two. ", ""]), "One. Two.");
  });
});

describe("mergeGeneratedPassage", () => {
  it("returns a single item unchanged", () => {
    const one: Sentence = {
      ...base,
      sourceText: "Hello.",
      referenceTranslation: "Salve.",
      hints: ["greeting"],
    };
    assert.deepEqual(mergeGeneratedPassage([one]), [one]);
  });

  it("merges multiple sentences into one passage", () => {
    const merged = mergeGeneratedPassage([
      {
        ...base,
        id: "sent_1",
        sourceText: "The girl walks.",
        referenceTranslation: "Puella ambulat.",
        hints: ["nominative"],
        theme: "forum",
      },
      {
        ...base,
        id: "sent_2",
        sourceText: "She sees the forum.",
        referenceTranslation: "Forum videt.",
        hints: ["nominative", "accusative"],
      },
    ]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0]?.sourceText, "The girl walks. She sees the forum.");
    assert.equal(merged[0]?.referenceTranslation, "Puella ambulat. Forum videt.");
    assert.deepEqual(merged[0]?.hints, ["nominative", "accusative"]);
    assert.equal(merged[0]?.theme, "forum");
    assert.equal(merged[0]?.id, "sent_1_passage");
  });
});
