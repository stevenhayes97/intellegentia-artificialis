import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pluraleTantum, thirdDeclensionStem, vocativeInI } from "./dictionary/noun-stems.ts";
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

  it("finds turris-type pure i-stems", () => {
    assert.equal(thirdDeclensionStem("turris", "turris", "F"), "pure");
    assert.equal(thirdDeclensionStem("fēbris", "fēbris", "F"), "pure");
    assert.equal(thirdDeclensionStem("Tĭbĕris", "Tĭbĕris", "M"), "pure");
    assert.equal(thirdDeclensionStem("nāvis", "nāvis", "F"), "mixed");
  });

  it("honours the textbook -um exceptions", () => {
    for (const [nom, gen] of [["canis", "canis"], ["iuvenis", "iuvenis"], ["vātēs", "vātis"], ["parens", "parentis"]]) {
      assert.equal(thirdDeclensionStem(nom, gen, "M"), "consonant", nom);
    }
  });
});

describe("vocativeInI", () => {
  it("covers proper names, filius and genius only", () => {
    assert.equal(vocativeInI("fīlius"), true);
    assert.equal(vocativeInI("gĕnĭus"), true);
    assert.equal(vocativeInI("Vergilius"), true);
    assert.equal(vocativeInI("nuntius"), false);
    assert.equal(vocativeInI("amīcus"), false);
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

  it("gives -ius proper names, filius and genius a vocative in -ī", () => {
    assert.equal(column("filius", 0)[5], "fīlī");
    assert.equal(column("genius", 0)[5], "genī");
    assert.equal(column("Vergilius", 0)[5], "Vergilī");
    assert.equal(column("amicus2", 0)[5], "amīce");
    assert.equal(column("dominus", 0)[5], "domine");
  });

  it("gives turris-type nouns accusative -im and ablative -ī", () => {
    for (const [key, accusative, ablative] of [
      ["turris", "turrim", "turrī"],
      ["febris", "fēbrim", "fēbrī"],
      ["sitis", "sitim", "sitī"],
      ["puppis", "puppim", "puppī"],
    ] as const) {
      const singular = column(key, 0);
      assert.equal(singular[3], accusative, key);
      assert.equal(singular[4], ablative, key);
      assert.equal(column(key, 1)[1].endsWith("ium"), true, key);
    }
    assert.equal(column("navis", 0)[3], "nāvem");
    assert.equal(column("hostis", 0)[4], "hoste");
  });

  it("keeps the stem i before -īs in -ius adjectives", () => {
    // Columns: M. sg., F. sg., N. sg., M. pl., F. pl., N. pl.
    assert.equal(column("medius1", 3)[2], "mediīs");
    assert.equal(column("medius1", 4)[4], "mediīs");
    assert.equal(column("egregius", 5)[2], "ēgregiīs");
    assert.equal(column("bonus", 3)[2], "bonīs");
    assert.equal(column("unus", 0)[1], "ūnīus");
  });

  it("declines third-declension -is, -e adjectives as i-stems", () => {
    assert.equal(column("omnis", 0)[4], "omnī");
    assert.equal(column("omnis", 2)[0], "omne");
    assert.equal(column("omnis", 3)[1], "omnium");
    assert.equal(column("omnis", 3)[2], "omnibus");
    assert.equal(column("omnis", 5)[0], "omnia");
    assert.equal(column("fortis", 4)[4], "fortibus");
  });

  it("keeps the stem i before -īs in -ia and -ius nouns", () => {
    assert.equal(column("provincia", 1)[2], "prōvinciīs");
    assert.equal(column("gloria", 1)[4], "glōriīs");
    assert.equal(column("filius", 1)[2], "fīliīs");
  });
});
