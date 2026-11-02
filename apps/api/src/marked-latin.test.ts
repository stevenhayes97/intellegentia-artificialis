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
});
