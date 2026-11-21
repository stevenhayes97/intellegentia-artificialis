import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pluraleTantum, thirdDeclensionStem } from "./dictionary/noun-stems.ts";
import { loadWord } from "./dictionary/word.ts";

function column(key: string, index: number): string[] {
  const table = loadWord(key)?.table;
  assert.ok(table, `${key} has a table`);
  return table.rows.map((row) => row.cells[index] ?? "");
}

describe("thirdDeclensionStem", () => {
  it("keeps consonant stems", () => {
    assert.equal(thirdDeclensionStem("rēx", "rēgis", "M"), "consonant");
    assert.equal(thirdDeclensionStem("mīles", "mīlitis", "M"), "consonant");
    assert.equal(thirdDeclensionStem("corpus", "corporis", "N"), "consonant");
    assert.equal(thirdDeclensionStem("nectar", "nectăris", "N"), "consonant");
  });

  it("finds mixed i-stems", () => {
    assert.equal(thirdDeclensionStem("nāvis", "nāvis", "F"), "mixed");
    assert.equal(thirdDeclensionStem("nūbēs", "nūbis", "F"), "mixed");
    assert.equal(thirdDeclensionStem("urbs", "urbis", "F"), "mixed");
    assert.equal(thirdDeclensionStem("nox", "noctis", "F"), "mixed");
    assert.equal(thirdDeclensionStem("cor", "cordis", "N"), "mixed");
    assert.equal(thirdDeclensionStem("cliens", "clientis", "M"), "mixed");
  });

  it("finds pure i-stem neuters", () => {
    assert.equal(thirdDeclensionStem("mare", "maris", "N"), "pure");
    assert.equal(thirdDeclensionStem("animal", "animālis", "N"), "pure");
    assert.equal(thirdDeclensionStem("exemplar", "exemplāris", "N"), "pure");
  });

  it("honours the textbook -um exceptions", () => {
    for (const [nom, gen] of [["canis", "canis"], ["iuvenis", "iuvenis"], ["vātēs", "vātis"], ["parens", "parentis"]]) {
      assert.equal(thirdDeclensionStem(nom, gen, "M"), "consonant", nom);
    }
  });
});

describe("pluraleTantum", () => {
  it("reads the plural from the nominative and genitive ending", () => {
    assert.equal(pluraleTantum("dīvĭtĭae", "ārum")?.strip, "ae");
    assert.equal(pluraleTantum("līberi", "ōrum")?.strip, "i");
    assert.equal(pluraleTantum("arma", "ōrum")?.strip, "a");
    assert.equal(pluraleTantum("moenĭa", "ĭum")?.strip, "ia");
    assert.equal(pluraleTantum("Alpes", "ium")?.strip, "es");
    assert.equal(pluraleTantum("Īdus", "ŭum")?.strip, "us");
  });

  it("ignores singular nouns", () => {
    assert.equal(pluraleTantum("puella", "ae"), null);
    assert.equal(pluraleTantum("nāvis", "is"), null);
    assert.equal(pluraleTantum("dŏmus", "ūs"), null);
  });
});

describe("noun tables", () => {
  it("gives mixed i-stems a genitive plural in -ium", () => {
    assert.equal(column("classis", 1)[1], "classium");
    assert.equal(column("urbs", 1)[1], "urbium");
    assert.equal(column("cor", 1)[1], "cordium");
    assert.equal(column("cor", 1)[0], "corda");
    assert.equal(column("canis1", 1)[1], "canum");
    assert.equal(column("miles", 1)[1], "mīlitum");
  });

  it("declines pure i-stem neuters with -ī, -ia, -ium", () => {
    const singular = column("mare", 0);
    const plural = column("mare", 1);
    assert.equal(singular[4], "marī");
    assert.deepEqual([plural[0], plural[1], plural[3]], ["maria", "marium", "maria"]);
    assert.equal(column("animal", 1)[0], "animālia");
  });

  it("builds a plural-only table for pluralia tantum", () => {
    for (const [key, forms] of [
      ["reliquiae", ["rēliquiae", "rēliquiārum", "rēliquiīs", "rēliquiās", "rēliquiīs", "rēliquiae"]],
      ["arma", ["arma", "armōrum", "armīs", "arma", "armīs", "arma"]],
      ["liberi", ["līberī", "līberōrum", "līberīs", "līberōs", "līberīs", "līberī"]],
      ["moenia1", ["moenia", "moenium", "moenibus", "moenia", "moenibus", "moenia"]],
      ["Idus", ["Īdūs", "Īduum", "Īdibus", "Īdūs", "Īdibus", "Īdūs"]],
    ] as const) {
      const table = loadWord(key)?.table;
      assert.deepEqual(table?.columns, ["Case", "Plural"], key);
      assert.deepEqual(column(key, 0), forms, key);
    }
  });

  it("keeps the stem i before -īs in -ia and -ius nouns", () => {
    assert.equal(column("provincia", 1)[2], "prōvinciīs");
    assert.equal(column("gloria", 1)[4], "glōriīs");
    assert.equal(column("filius", 1)[2], "fīliīs");
  });
});
