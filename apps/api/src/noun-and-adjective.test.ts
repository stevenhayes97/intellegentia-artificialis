import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import { partOfSpeechFilterGroup, type PartOfSpeech } from "./dictionary/part-of-speech.ts";
import { searchForms } from "./dictionary/search.ts";
import { secondaryPartOfSpeech } from "./dictionary/secondary-part-of-speech.ts";
import { loadWord } from "./dictionary/word.ts";

type Row = { key: string; primary: string; also: string };

const rows: Row[] = readFileSync(new URL("../db-fixes/0058-noun-and-adjective.tsv", import.meta.url), "utf8")
  .split("\n")
  .filter((line) => line.trim() && !line.startsWith("#") && !line.startsWith("entry_key\t"))
  .map((line) => {
    const [key, primary, also] = line.split("\t").map((cell) => cell.trim());
    return { key, primary, also };
  });

function cells(key: string, label: string): string[] {
  const table = loadWord(key)?.table;
  return table?.rows.find((row) => row.label === label)?.cells ?? [];
}

describe("words used both as nouns and as adjectives (db-fixes/0058)", () => {
  // Checks that the list is not empty and names each entry once, and that every word on it is a curated learner entry.
  // The list is the one source of truth for these words; a typo in a key would silently do nothing.
  it("lists curated entries, each once", () => {
    assert.ok(rows.length >= 20);
    assert.equal(new Set(rows.map((row) => row.key)).size, rows.length);
    const curated = dictionaryDb.prepare(`SELECT COUNT(*) AS n FROM curated_definitions WHERE entry_key = ?`);
    for (const row of rows) {
      assert.ok((curated.get(row.key) as { n: number }).n > 0, `${row.key} has no curated gloss`);
    }
  });

  // Checks that each word's page shows the primary part of speech the list gives, with the other one as "also".
  // senex was labelled an adjective while its glosses and its use are a noun's; the page must say noun, also adjective.
  it("gives each word page its primary and secondary part of speech", () => {
    for (const row of rows) {
      const word = loadWord(row.key)?.word;
      assert.ok(word, row.key);
      // sapiens is a participial adjective, which counts as an adjective.
      assert.equal(partOfSpeechFilterGroup(word.partOfSpeech as PartOfSpeech), row.primary, `${row.key} label`);
      if (row.primary === "noun") assert.equal(word.class, "noun", `${row.key} table`);
      assert.equal(word.alsoPartOfSpeech, row.also || null, `${row.key} also`);
      assert.equal(secondaryPartOfSpeech(row.key), row.also || null, `${row.key} table`);
    }
    assert.equal(loadWord("rex1")?.word.alsoPartOfSpeech, null);
  });

  // Checks that senex and iuvenis decline as consonant-stem nouns (sene, senum; iuvene, iuvenum) with no neuter.
  // As adjectives they got made-up forms: neuter senia, genitive plural senium and iuvenium, ablative seni.
  it("declines senex and iuvenis as nouns", () => {
    const senex = loadWord("senex");
    assert.equal(senex?.word.gender, "M");
    assert.equal(senex?.word.gloss, "old man");
    assert.equal(senex?.table?.columns.length, 3);
    assert.deepEqual(cells("senex", "Genitive"), ["senis", "senum"]);
    assert.equal(cells("senex", "Ablative")[0], "sene");
    assert.deepEqual(cells("juvenis", "Genitive"), ["iuvenis", "iuvenum"]);
    assert.equal(cells("juvenis", "Ablative")[0], "iuvene");
    assert.equal(loadWord("juvenis")?.word.gloss, "young man, youth");
    assert.equal(loadWord("medicus1")?.word.gloss, "doctor, physician");
  });

  // Checks that the adjective filter in English search finds senex for "old", through its secondary part of speech.
  // A student filtering to adjectives should still meet a noun that is also used as one.
  it("lets the adjective filter find nouns also used as adjectives", () => {
    const adjectives = searchForms("old", { mode: "english", partsOfSpeech: new Set(["adjective"]) }).matches;
    assert.ok(adjectives.some((match) => match.key === "senex"));
  });
});
