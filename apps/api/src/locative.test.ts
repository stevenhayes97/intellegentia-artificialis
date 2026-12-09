import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describesTownOrIsland, hasLocative } from "./dictionary/locative.ts";
import { loadWord } from "./dictionary/word.ts";

function locative(key: string): string[] | undefined {
  return loadWord(key)?.table?.rows.find((row) => row.label === "Locative")?.cells;
}

describe("locative row", () => {
  // Checks that plural town names (Pompeii, Athens, Gades) show a locative in the ablative plural form, with a note saying so.
  // The tutor rules stress that the locative is not the genitive, and plural names are where they differ.
  it("uses the ablative plural for plural town names, not the genitive", () => {
    assert.deepEqual(locative("Pompeji"), ["Pompēiīs"]);
    assert.deepEqual(locative("Athenae"), ["Athēnīs"]);
    assert.deepEqual(locative("Gades"), ["Gādibus"]);
    assert.match(loadWord("Pompeji")?.table?.note ?? "", /ablative plural form/);
  });

  // Checks that singular first- and second-declension town names (Roma, Tarentum, Corinthus, Cyprus) show a locative that matches the genitive.
  // These are the classic textbook locatives, like Romae, and must be shown correctly.
  it("matches the genitive for singular first- and second-declension names", () => {
    assert.deepEqual(locative("Roma"), ["Rōmae", ""]);
    assert.deepEqual(locative("Tarentum"), ["Tarentī", ""]);
    assert.deepEqual(locative("Corinthus"), ["Corinthī", ""]);
    assert.deepEqual(locative("Cyprus1"), ["Cȳprī", ""]);
  });

  // Checks that a third-declension town name (Carthago) lists both the -i and -e locative forms.
  // Both forms are attested, and showing only one would let the tutor mark a correct answer wrong.
  it("gives the dative and ablative forms for third-declension names", () => {
    assert.deepEqual(locative("Carthago1"), ["Carthāginī, Carthāgine", ""]);
  });

  // Checks that domus, rus and humus show their special locatives (domī, rūrī or rūre, humī).
  // These common nouns keep a locative even though they are not place names, and students meet them early.
  it("covers domus, rus and humus", () => {
    assert.deepEqual(locative("domus"), ["domī", ""]);
    assert.deepEqual(locative("rus"), ["rūrī, rūre", ""]);
    assert.deepEqual(locative("humus"), ["humī", ""]);
  });

  // Checks that ordinary nouns, countries, large islands, people and rivers have no locative row and keep the usual six cases.
  // Adding a locative to words that do not have one would teach forms that are not Latin.
  it("is left out for nouns without a locative", () => {
    for (const key of ["puella", "Italia", "Sicilia", "Lydia", "Caesar", "Rhodanus", "Olciniates"]) {
      assert.equal(locative(key), undefined, key);
      assert.equal(loadWord(key)?.table?.rows.length, 6, key);
    }
  });
});

describe("describesTownOrIsland", () => {
  // Checks that the town-or-island test reads the start of the Lewis & Short description and accepts cities and small islands but not districts, countries, peoples or inhabitants.
  // The locative row is added based on this test, so a wrong match would give a locative to words that should not have one.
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

  // Checks that a large island (Sicilia) and an ordinary noun (hortus) have no locative, while rus does.
  // Large islands use in plus ablative, not the locative, and ordinary nouns must only get one if they are on the special list.
  it("skips large islands and common nouns outside the list", () => {
    assert.equal(hasLocative("Sicilia"), false);
    assert.equal(hasLocative("hortus"), false);
    assert.equal(hasLocative("rus"), true);
  });
});

describe("endings the marking used to leave bare", () => {
  function rows(key: string): Record<string, string[]> {
    return Object.fromEntries((loadWord(key)?.table?.rows ?? []).map((row) => [row.label, row.cells]));
  }

  // Checks that feminine second-declension -us nouns (humus, Corinthus) get long-vowel marks on their genitive and ablative endings.
  // The marking once skipped these nouns because they are feminine, leaving bare endings in the table.
  it("marks feminine second-declension -us nouns like dominus", () => {
    assert.deepEqual(rows("humus").Genitive, ["humī", "humōrum"]);
    assert.deepEqual(rows("Corinthus").Ablative, ["Corinthō", "Corinthīs"]);
  });

  // Checks that third-declension tables mark nominative -ō, plural -ēs and dative -ī (legio).
  // These long endings were once left unmarked, and they help students tell the cases apart.
  it("marks the third-declension dative, plural -ēs and nominative -ō", () => {
    assert.deepEqual(rows("legio").Nominative, ["legiō", "legiōnēs"]);
    assert.deepEqual(rows("legio").Dative, ["legiōnī", "legiōnibus"]);
  });

  // Checks that fifth-declension tables mark their long vowels (diēī, diērum, reī, rēbus, rē).
  // The fifth declension was once left unmarked, and its long vowels are part of learning these forms.
  it("marks the fifth declension", () => {
    assert.deepEqual(rows("dies").Genitive, ["diēī", "diērum"]);
    assert.deepEqual(rows("res").Dative, ["reī", "rēbus"]);
    assert.deepEqual(rows("res").Ablative, ["rē", "rēbus"]);
  });
});
