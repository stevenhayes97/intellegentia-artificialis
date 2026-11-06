import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadWord } from "./dictionary/word.ts";

describe("marked paradigm tables", () => {
  it("marks second-declension tables from Lewis & Short orthography", () => {
    const body = loadWord("amicus2");
    assert.equal(body.table?.kind, "declension");
    const rows = Object.fromEntries(body.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.deepEqual(rows.Nominative, ["amīcus", "amīcī"]);
    assert.deepEqual(rows.Genitive, ["amīcī", "amīcōrum"]);
    assert.deepEqual(rows.Accusative, ["amīcum", "amīcōs"]);
  });

  it("marks first-declension long endings in the paradigm", () => {
    const body = loadWord("puella");
    const ablative = body.table?.rows.find((row) => row.label === "Ablative");
    assert.deepEqual(ablative?.cells, ["puellā", "puellīs"]);
    const genitive = body.table?.rows.find((row) => row.label === "Genitive");
    assert.equal(genitive?.cells[1], "puellārum");
  });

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

  it("keeps headword vowel marks on forms that differ from the headword", () => {
    const rows = Object.fromEntries(loadWord("poeta")?.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.equal(rows.Accusative?.[0], "poētam");
  });

  it("declines -er proper nouns whose genitive repeats a consonant cluster", () => {
    const rows = Object.fromEntries(loadWord("Pulcher2")?.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.deepEqual(rows.Nominative, ["Pulcher", "Pulchri"]);
    assert.deepEqual(rows.Genitive, ["Pulchri", "Pulchrorum"]);
  });

  it("marks fourth-declension long -ūs in singular genitive and plural", () => {
    const body = loadWord("senatus");
    assert.equal(body.table?.kind, "declension");
    const rows = Object.fromEntries(body.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.deepEqual(rows.Nominative, ["senātus", "senātūs"]);
    assert.deepEqual(rows.Genitive, ["senātūs", "senātuum"]);
    assert.deepEqual(rows.Accusative, ["senātum", "senātūs"]);
    assert.deepEqual(rows.Vocative, ["senātus", "senātūs"]);
  });
});
