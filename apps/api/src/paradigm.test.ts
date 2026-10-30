import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { declensionTable } from "./dictionary/paradigm.ts";

function genitives(orthography: string, genitive: string): [string, string] | null {
  const table = declensionTable({ className: "noun", declension: 2, gender: "M", orthography, genitive });
  const row = table?.rows.find((item) => item.label === "Genitive");
  return row ? [row.cells[0] ?? "", row.cells[1] ?? ""] : null;
}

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
