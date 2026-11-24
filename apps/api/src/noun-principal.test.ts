import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nounPrincipalHighlight } from "./dictionary/noun-principal.ts";

describe("nounPrincipalHighlight", () => {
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

  it("handles second-declension -er nouns", () => {
    assert.deepEqual(nounPrincipalHighlight("puer", "ĕri", 2, "M"), {
      genitiveStem: "puĕr",
      genitiveEnding: "i",
    });
  });
});