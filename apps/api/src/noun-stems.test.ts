import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ablativeInI, pluraleTantum, thirdDeclensionStem, vocativeInI } from "./dictionary/noun-stems.ts";
import { loadWord } from "./dictionary/word.ts";

function column(key: string, index: number): string[] {
  const table = loadWord(key)?.table;
  assert.ok(table, `${key} has a table`);
  return table.rows.map((row) => row.cells[index] ?? "");
}

describe("thirdDeclensionStem", () => {
  // Checks that consonant-stem third-declension nouns (rex, miles, corpus, nectar) are classed as consonant stems.
  // The stem type decides endings like the genitive plural -um versus -ium, so a wrong class gives wrong forms.
  it("keeps consonant stems", () => {
    assert.equal(thirdDeclensionStem("rēx", "rēgis", "M"), "consonant");
    assert.equal(thirdDeclensionStem("mīles", "mīlitis", "M"), "consonant");
    assert.equal(thirdDeclensionStem("corpus", "corporis", "N"), "consonant");
    assert.equal(thirdDeclensionStem("nectar", "nectăris", "N"), "consonant");
  });

  // Checks that mixed i-stems (navis, nubes, urbs, nox, cor, cliens) are recognized.
  // Mixed i-stems take -ium in the genitive plural, which students are tested on.
  it("finds mixed i-stems", () => {
    assert.equal(thirdDeclensionStem("nāvis", "nāvis", "F"), "mixed");
    assert.equal(thirdDeclensionStem("nūbēs", "nūbis", "F"), "mixed");
    assert.equal(thirdDeclensionStem("urbs", "urbis", "F"), "mixed");
    assert.equal(thirdDeclensionStem("nox", "noctis", "F"), "mixed");
    assert.equal(thirdDeclensionStem("cor", "cordis", "N"), "mixed");
    assert.equal(thirdDeclensionStem("cliens", "clientis", "M"), "mixed");
  });

  // Checks that neuters ending in -e, -al and -ar (mare, animal, exemplar) are classed as pure i-stems.
  // These nouns take -ī, -ia and -ium, unlike consonant-stem neuters.
  it("finds pure i-stem neuters", () => {
    assert.equal(thirdDeclensionStem("mare", "maris", "N"), "pure");
    assert.equal(thirdDeclensionStem("animal", "animālis", "N"), "pure");
    assert.equal(thirdDeclensionStem("exemplar", "exemplāris", "N"), "pure");
  });

  // Checks that turris-type nouns (turris, febris, Tiberis) are pure i-stems, while navis stays mixed.
  // Pure i-stems take accusative -im and ablative -ī, so they must be told apart from mixed stems like navis.
  it("finds turris-type pure i-stems", () => {
    assert.equal(thirdDeclensionStem("turris", "turris", "F"), "pure");
    assert.equal(thirdDeclensionStem("fēbris", "fēbris", "F"), "pure");
    assert.equal(thirdDeclensionStem("Tĭbĕris", "Tĭbĕris", "M"), "pure");
    assert.equal(thirdDeclensionStem("nāvis", "nāvis", "F"), "mixed");
  });

  // Checks that the textbook exceptions canis, iuvenis, vates and parens are treated as consonant stems.
  // These nouns look like i-stems but take -um in the genitive plural, and textbooks teach them as exceptions.
  it("honours the textbook -um exceptions", () => {
    for (const [nom, gen] of [
      ["canis", "canis"],
      ["iuvenis", "iuvenis"],
      ["vātēs", "vātis"],
      ["parens", "parentis"],
    ]) {
      assert.equal(thirdDeclensionStem(nom, gen, "M"), "consonant", nom);
    }
  });
});

describe("ablativeInI", () => {
  // Checks the adjectives used as nouns whose ablative is -ī (A&G § 76 a 2, and the ships and axe that classical authors write with -ī).
  // aqualis and triremis became nouns in db-fixes/0058; their tables must keep aquālī and trirēmī, while nāvis keeps nāve.
  it("gives aquālis and trirēmis an ablative in -ī and leaves nāvis in -e", () => {
    assert.equal(ablativeInI("aquālis"), true);
    assert.equal(ablativeInI("tribulis"), true);
    assert.equal(ablativeInI("trirēmis"), true);
    assert.equal(ablativeInI("bipennis"), true);
    assert.equal(ablativeInI("nāvis"), false);
    const ablative = (key: string) => loadWord(key)?.table?.rows.find((row) => row.label === "Ablative")?.cells;
    assert.deepEqual(ablative("aqualis"), ["aquālī", "aquālibus"]);
    assert.deepEqual(ablative("triremis"), ["trirēmī", "trirēmibus"]);
  });
});

describe("vocativeInI", () => {
  // Checks that only -ius proper names, filius and genius get a vocative in -ī, while nuntius and amicus do not.
  // The -ī vocative is limited to these words, and giving it to others would teach a wrong form.
  it("covers proper names, filius and genius only", () => {
    assert.equal(vocativeInI("fīlius"), true);
    assert.equal(vocativeInI("gĕnĭus"), true);
    assert.equal(vocativeInI("Vergilius"), true);
    assert.equal(vocativeInI("nuntius"), false);
    assert.equal(vocativeInI("amīcus"), false);
  });
});

describe("pluraleTantum", () => {
  // Checks that plural-only nouns (divitiae, liberi, arma, moenia, Alpes, Idus) are recognized and the right plural ending is found to strip.
  // The ending is used to build the stem for the plural table, and each declension has a different one.
  it("reads the plural from the nominative and genitive ending", () => {
    assert.equal(pluraleTantum("dīvĭtĭae", "ārum")?.strip, "ae");
    assert.equal(pluraleTantum("līberi", "ōrum")?.strip, "i");
    assert.equal(pluraleTantum("arma", "ōrum")?.strip, "a");
    assert.equal(pluraleTantum("moenĭa", "ĭum")?.strip, "ia");
    assert.equal(pluraleTantum("Alpes", "ium")?.strip, "es");
    assert.equal(pluraleTantum("Īdus", "ŭum")?.strip, "us");
  });

  // Checks that ordinary singular nouns (puella, navis, domus) are not treated as plural-only.
  // A false match would drop the singular column from a normal noun's table.
  it("ignores singular nouns", () => {
    assert.equal(pluraleTantum("puella", "ae"), null);
    assert.equal(pluraleTantum("nāvis", "is"), null);
    assert.equal(pluraleTantum("dŏmus", "ūs"), null);
  });
});

describe("noun tables", () => {
  // Checks that mixed i-stems get a genitive plural in -ium in the table, while canis and miles keep -um.
  // This is the visible result of the stem classification on the word page.
  it("gives mixed i-stems a genitive plural in -ium", () => {
    assert.equal(column("classis", 1)[1], "classium");
    assert.equal(column("urbs", 1)[1], "urbium");
    assert.equal(column("cor", 1)[1], "cordium");
    assert.equal(column("cor", 1)[0], "corda");
    assert.equal(column("canis1", 1)[1], "canum");
    assert.equal(column("miles", 1)[1], "mīlitum");
  });

  // Checks that pure i-stem neuters decline with ablative -ī and plural -ia, -ium (mare, animal).
  // These endings differ from consonant-stem neuters, and the table must show them correctly.
  it("declines pure i-stem neuters with -ī, -ia, -ium", () => {
    const singular = column("mare", 0);
    const plural = column("mare", 1);
    assert.equal(singular[4], "marī");
    assert.deepEqual([plural[0], plural[1], plural[3]], ["maria", "marium", "maria"]);
    assert.equal(column("animal", 1)[0], "animālia");
  });

  // Checks that plural-only nouns get a table with only a Plural column and the correct forms in every case.
  // Showing invented singular forms for words like arma or Idus would teach forms that do not exist.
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

  // Checks the vocative singular: fīlī, genī and Vergilī, but amīce and domine for ordinary -us nouns.
  // This confirms the -ī vocative rule reaches the generated tables.
  it("gives -ius proper names, filius and genius a vocative in -ī", () => {
    assert.equal(column("filius", 0)[5], "fīlī");
    assert.equal(column("genius", 0)[5], "genī");
    assert.equal(column("Vergilius", 0)[5], "Vergilī");
    assert.equal(column("amicus2", 0)[5], "amīce");
    assert.equal(column("dominus", 0)[5], "domine");
  });

  // Checks that turris-type nouns show accusative -im, ablative -ī and genitive plural -ium, while navis and hostis keep -em and -e.
  // These are the forms that tell pure i-stems apart from mixed ones in a table.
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

  // Checks that -ius adjectives keep the stem i before -īs (mediīs, ēgregiīs), alongside bonīs and the genitive ūnīus.
  // Dropping the stem i would give wrong forms like medīs.
  it("keeps the stem i before -īs in -ius adjectives", () => {
    // Columns: M. sg., F. sg., N. sg., M. pl., F. pl., N. pl.
    assert.equal(column("medius1", 3)[2], "mediīs");
    assert.equal(column("medius1", 4)[4], "mediīs");
    assert.equal(column("egregius", 5)[2], "ēgregiīs");
    assert.equal(column("bonus", 3)[2], "bonīs");
    assert.equal(column("unus", 0)[1], "ūnīus");
  });

  // Checks that third-declension -is, -e adjectives decline as i-stems (omnī, omne, omnium, omnibus, omnia, fortibus).
  // These adjectives are very common and follow the i-stem pattern in every gender.
  it("declines third-declension -is, -e adjectives as i-stems", () => {
    assert.equal(column("omnis", 0)[4], "omnī");
    assert.equal(column("omnis", 2)[0], "omne");
    assert.equal(column("omnis", 3)[1], "omnium");
    assert.equal(column("omnis", 3)[2], "omnibus");
    assert.equal(column("omnis", 5)[0], "omnia");
    assert.equal(column("fortis", 4)[4], "fortibus");
  });

  // Checks that -ia and -ius nouns keep the stem i before -īs (prōvinciīs, glōriīs, fīliīs).
  // Dropping the stem i would give wrong forms like prōvincīs.
  it("keeps the stem i before -īs in -ia and -ius nouns", () => {
    assert.equal(column("provincia", 1)[2], "prōvinciīs");
    assert.equal(column("gloria", 1)[4], "glōriīs");
    assert.equal(column("filius", 1)[2], "fīliīs");
  });
});
