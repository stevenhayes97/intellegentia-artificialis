import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nounPrincipalHighlight } from "./dictionary/noun-principal.ts";

describe("nounPrincipalHighlight", () => {
  // Checks that third-declension nouns (pater, rex) are split into the stem from the genitive and the ending -is.
  // The UI highlights the genitive stem, and in the third declension it often differs from the nominative, which is what students need to learn.
  it("splits third-declension stems from the genitive", () => {
    assert.deepEqual(nounPrincipalHighlight("pater", "tris", 3, "M"), {
      genitiveStem: "patr",
      genitiveEnding: "is",
    });
    assert.deepEqual(nounPrincipalHighlight("rex", "rēgis", 3, "M"), {
      genitiveStem: "rēg",
      genitiveEnding: "is",
    });
  });

  // Checks that first- and second-declension nouns (puella, amicus) split into stem and genitive ending -ae or -i.
  // These are the most common noun types, so the highlight must be right for the basic cases too.
  it("splits first- and second-declension stems", () => {
    assert.deepEqual(nounPrincipalHighlight("puella", "ae", 1, "F"), {
      genitiveStem: "puell",
      genitiveEnding: "ae",
    });
    assert.deepEqual(nounPrincipalHighlight("amicus", "i", 2, "M"), {
      genitiveStem: "amic",
      genitiveEnding: "i",
    });
  });

  // Checks that a second-declension -er noun (puer) keeps the e in its stem (puĕr + i).
  // Nouns like puer keep the e while others like ager drop it, so the stem must come from the dictionary genitive rather than a rule.
  it("handles second-declension -er nouns", () => {
    assert.deepEqual(nounPrincipalHighlight("puer", "ĕri", 2, "M"), {
      genitiveStem: "puĕr",
      genitiveEnding: "i",
    });
  });
});
