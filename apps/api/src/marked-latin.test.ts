import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import { loadWord } from "./dictionary/word.ts";

describe("marked paradigm tables", () => {
  // Checks that the amicus table is marked with long vowels taken from the Lewis & Short spelling (amīcus, amīcī, amīcōrum).
  // Students learn vowel length from the tables, so the headword's long vowels must carry through to every form.
  it("marks second-declension tables from Lewis & Short orthography", () => {
    const body = loadWord("amicus2");
    assert.equal(body.table?.kind, "declension");
    const rows = Object.fromEntries(body.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.deepEqual(rows.Nominative, ["amīcus", "amīcī"]);
    assert.deepEqual(rows.Genitive, ["amīcī", "amīcōrum"]);
    assert.deepEqual(rows.Accusative, ["amīcum", "amīcōs"]);
  });

  // Checks that first-declension tables mark the long endings (puellā, puellīs, puellārum).
  // The long ablative ā is the only thing that tells it apart from the nominative in writing.
  it("marks first-declension long endings in the paradigm", () => {
    const body = loadWord("puella");
    const ablative = body.table?.rows.find((row) => row.label === "Ablative");
    assert.deepEqual(ablative?.cells, ["puellā", "puellīs"]);
    const genitive = body.table?.rows.find((row) => row.label === "Genitive");
    assert.equal(genitive?.cells[1], "puellārum");
  });

  // Checks that masculine and common first-declension nouns (agricola, nauta, incola) also get the long ablative ā and genitive plural ārum.
  // These nouns look like exceptions because they are masculine, but they decline exactly like puella.
  it("marks the long -ā ablative on masculine and common first-declension nouns", () => {
    for (const [key, nominative, ablative] of [
      ["agricola1", "agricola", "agricolā"],
      ["nauta", "nauta", "nautā"],
      ["incola", "incola", "incolā"],
    ]) {
      const rows = Object.fromEntries(loadWord(key)?.table?.rows.map((row) => [row.label, row.cells]) ?? []);
      assert.equal(rows.Nominative?.[0], nominative, key);
      assert.equal(rows.Ablative?.[0], ablative, key);
      assert.equal(rows.Genitive?.[1], `${nominative}rum`.replace(/arum$/, "ārum"), key);
    }
  });

  // Checks that forms other than the headword keep the headword's vowel marks (poētam).
  // The long vowel in the stem stays in every case, not just in the nominative.
  it("keeps headword vowel marks on forms that differ from the headword", () => {
    const rows = Object.fromEntries(loadWord("poeta")?.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.equal(rows.Accusative?.[0], "poētam");
  });

  // Checks that -er proper nouns with a genitive like Pulchri are declined from the genitive stem.
  // Building the forms from the nominative would give wrong forms such as Pulcheri.
  it("declines -er proper nouns whose genitive repeats a consonant cluster", () => {
    const rows = Object.fromEntries(loadWord("Pulcher2")?.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.deepEqual(rows.Nominative, ["Pulcher", "Pulchri"]);
    assert.deepEqual(rows.Genitive, ["Pulchri", "Pulchrorum"]);
  });

  // Checks that every fourth-declension noun with a singular (over 800) has a genitive singular ending in -ūs.
  // The long ū is the main thing that tells the fourth-declension genitive apart from the nominative, so the whole class is checked.
  it("gives every fourth-declension noun table a genitive singular in -ūs", () => {
    const keys = dictionaryDb
      .prepare("SELECT entry_key FROM entries WHERE declension = 4 AND part_of_speech LIKE 'noun%'")
      .all() as Array<{ entry_key: string }>;
    let checked = 0;
    for (const { entry_key } of keys) {
      const table = loadWord(entry_key)?.table;
      // Plural-only nouns (Īdūs, uum) have no singular column to check.
      if (!table || !table.columns.includes("Singular")) continue;
      const genitive = table.rows.find((row) => row.label === "Genitive")?.cells[0] ?? "";
      assert.match(genitive, /ūs$/, entry_key);
      checked += 1;
    }
    assert.ok(checked > 800, `only ${checked} fourth-declension tables`);
  });

  // Checks that neuter fourth-declension nouns like cornu decline with -ū, -ūs and -ibus endings.
  // Neuter -ū nouns follow a different pattern from -us nouns, and using the masculine one would give wrong forms.
  it("declines neuter fourth-declension -ū nouns", () => {
    const rows = Object.fromEntries(loadWord("cornu")?.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.deepEqual(rows.Nominative, ["cornū", "cornua"]);
    assert.deepEqual(rows.Genitive, ["cornūs", "cornuum"]);
    assert.deepEqual(rows.Dative, ["cornū", "cornibus"]);
  });

  // Checks every case of senatus, with long -ūs in the genitive singular and in the plural.
  // Fourth-declension -us nouns look like second declension, and the full table makes the difference visible.
  it("marks fourth-declension long -ūs in singular genitive and plural", () => {
    const body = loadWord("senatus");
    assert.equal(body.table?.kind, "declension");
    const rows = Object.fromEntries(body.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.deepEqual(rows.Nominative, ["senātus", "senātūs"]);
    assert.deepEqual(rows.Genitive, ["senātūs", "senātuum"]);
    assert.deepEqual(rows.Dative, ["senātuī", "senātibus"]);
    assert.deepEqual(rows.Accusative, ["senātum", "senātūs"]);
    assert.deepEqual(rows.Ablative, ["senātū", "senātibus"]);
    assert.deepEqual(rows.Vocative, ["senātus", "senātūs"]);
  });

  // Checks that amo's conjugation keeps the present system unmarked (amabam, amabo) while the perfect gets amāvi from the principal parts.
  // Lewis & Short only writes āvi, and the mark must land on the right a without spreading into forms where the vowel is short.
  it("marks conjugation cells from Lewis & Short principal parts", () => {
    const body = loadWord("amo");
    assert.equal(body.table?.kind, "conjugation");
    const cells = body.table?.rows[0]?.cells ?? [];
    assert.equal(cells[0], "amo");
    // The present system takes its marks from the lemma alone: the first a of amābam is short.
    assert.equal(cells[1], "amabam");
    assert.equal(cells[2], "amabo");
    // L&S writes only "āvi": its ā is the a after the stem, so the perfect is amāvi, not āmavi.
    assert.equal(cells[3], "amāvi");
    assert.equal(cells[4], "amāveram");
  });

  // Checks that the lemma's long vowels are kept in perfect forms only where the perfect shares the stem (dīxi), not where it changes (accessi).
  // Copying the lemma's marks blindly would give wrong forms like accēssi.
  it("keeps the lemma's marks to the stem the perfect shares with it", () => {
    const perfects = (key: string) => loadWord(key)?.table?.rows[0]?.cells.slice(3, 6);
    assert.deepEqual(perfects("dico2"), ["dīxi", "dīxeram", "dīxero"]);
    // accēdo's long ē is not in the perfect: accessi, not accēssi.
    assert.deepEqual(perfects("accedo"), ["accessi", "accesseram", "accessero"]);
  });
});
