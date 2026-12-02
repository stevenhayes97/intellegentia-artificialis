import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describesTownOrIsland, hasLocative } from "./dictionary/locative.ts";
import { loadWord } from "./dictionary/word.ts";

function locative(key: string): string[] | undefined {
  return loadWord(key)?.table?.rows.find((row) => row.label === "Locative")?.cells;
}

describe("locative row", () => {
  it("uses the ablative plural for plural town names, not the genitive", () => {
    assert.deepEqual(locative("Pompeji"), ["Pompēiīs"]);
    assert.deepEqual(locative("Athenae"), ["Athēnīs"]);
    assert.deepEqual(locative("Gades"), ["Gādibus"]);
    assert.match(loadWord("Pompeji")?.table?.note ?? "", /ablative plural form/);
  });

  it("matches the genitive for singular first- and second-declension names", () => {
    assert.deepEqual(locative("Roma"), ["Rōmae", ""]);
    assert.deepEqual(locative("Tarentum"), ["Tarentī", ""]);
    assert.deepEqual(locative("Cyprus1"), ["Cȳpri", ""]);
  });

  it("gives the dative and ablative forms for third-declension names", () => {
    assert.deepEqual(locative("Carthago1"), ["Carthāgini, Carthāgine", ""]);
  });

  it("covers domus, rus and humus", () => {
    assert.deepEqual(locative("domus"), ["domī", ""]);
    assert.deepEqual(locative("rus"), ["rūri, rūre", ""]);
    assert.deepEqual(locative("humus"), ["humi", ""]);
  });

  it("is left out for nouns without a locative", () => {
    for (const key of ["puella", "Italia", "Sicilia", "Lydia", "Caesar", "Rhodanus", "Olciniates"]) {
      assert.equal(locative(key), undefined, key);
      assert.equal(loadWord(key)?.table?.rows.length, 6, key);
    }
  });
});

describe("describesTownOrIsland", () => {
  it("reads Lewis & Short's opening description", () => {
    assert.ok(describesTownOrIsland("A maritime city in the south of Campania, overwhelmed"));
    assert.ok(describesTownOrIsland("= Κόρινθος, Corinth, a celebrated commercial city in the Peloponnesus"));
    assert.ok(describesTownOrIsland("Athens, the capital of Attica"));
    assert.ok(describesTownOrIsland("A small island in the Aegean Sea"));
    assert.ok(!describesTownOrIsland("A part of the city of Syracuse"));
    assert.ok(!describesTownOrIsland("A country in Asia Minor, the capital of which was Sardis"));
    assert.ok(!describesTownOrIsland("A people in Gaul, whose chief town was Autricum"));
    assert.ok(!describesTownOrIsland("The inhabitants of Olcinium, a seaport in Illyricum"));
  });

  it("skips large islands and common nouns outside the list", () => {
    assert.equal(hasLocative("Sicilia"), false);
    assert.equal(hasLocative("hortus"), false);
    assert.equal(hasLocative("rus"), true);
  });
});
