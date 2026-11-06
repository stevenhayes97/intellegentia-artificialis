import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { declensionTable } from "./dictionary/paradigm.ts";

function genitives(orthography: string, genitive: string): [string, string] | null {
  const table = declensionTable({ className: "noun", declension: 2, gender: "M", orthography, genitive });
  const row = table?.rows.find((item) => item.label === "Genitive");
  return row ? [row.cells[0] ?? "", row.cells[1] ?? ""] : null;
}

describe("declensionTable for first-declension nouns", () => {
  it("uses long -ā in the feminine singular ablative", () => {
    const table = declensionTable({
      className: "noun",
      declension: 1,
      gender: "F",
      orthography: "puella",
      genitive: "ae",
    });
    const ablative = table?.rows.find((row) => row.label === "Ablative");
    assert.equal(ablative?.cells[0], "puellā");
    const nominative = table?.rows.find((row) => row.label === "Nominative");
    assert.equal(nominative?.cells[0], "puella");
  });
});

describe("declensionTable for adjectives", () => {
  it("builds a three-gender table for a, um adjectives", () => {
    const table = declensionTable({
      className: "adjective",
      declension: null,
      gender: null,
      orthography: null,
      genitive: null,
      mainNotes: "bellus, a, um, adj.",
      key: "bellus",
    });
    assert.equal(table?.kind, "declension");
    assert.deepEqual(table?.columns, ["Case", "M. sg.", "F. sg.", "N. sg.", "M. pl.", "F. pl.", "N. pl."]);
    const nominative = table?.rows.find((row) => row.label === "Nominative");
    assert.deepEqual(nominative?.cells, ["bellus", "bella", "bellum", "belli", "bellae", "bella"]);
    const fAblative = table?.rows.find((row) => row.label === "Ablative");
    assert.equal(fAblative?.cells[1], "bellā");
  });

  it("builds a two-ending third-declension adjective table", () => {
    const table = declensionTable({
      className: "adjective",
      declension: 3,
      gender: null,
      orthography: null,
      genitive: null,
      mainNotes: "fortis, e, fortis",
      key: "fortis",
    });
    const nominative = table?.rows.find((row) => row.label === "Nominative");
    assert.deepEqual(nominative?.cells, ["fortis", "fortis", "forte", "fortes", "fortes", "fortia"]);
  });
});

describe("declensionTable for -er and -ir nouns", () => {
  it("keeps the e when Lewis & Short writes the genitive as -eri", () => {
    assert.deepEqual(genitives("pŭer", "ĕri"), ["pueri", "puerorum"]);
    assert.deepEqual(genitives("gĕner", "ĕri"), ["generi", "generorum"]);
  });

  it("drops the e when the genitive fragment starts at the consonant before it", () => {
    assert.deepEqual(genitives("ăger", "gri"), ["agri", "agrorum"]);
    assert.deepEqual(genitives("liber", "bri"), ["libri", "librorum"]);
    assert.deepEqual(genitives("măgister", "tri"), ["magistri", "magistrorum"]);
  });

  it("accepts a genitive written in full or as a bare -i", () => {
    assert.deepEqual(genitives("vĭr", "vĭri"), ["viri", "virorum"]);
    assert.deepEqual(genitives("puer", "i"), ["pueri", "puerorum"]);
  });

  it("gives up on a fragment it cannot attach", () => {
    assert.equal(genitives("puer", "ōrum"), null);
    assert.equal(genitives("puer", "xi"), null);
  });
});
