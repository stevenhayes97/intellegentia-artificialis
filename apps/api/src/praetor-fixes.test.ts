// db-fixes 0071 to 0075, and 0085: errors that /praetor found stay corrected.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dictionaryDb } from "./dictionary/db.ts";
import { loadWord } from "./dictionary/word.ts";

const editsOf = (file: string): [string, string, string][] =>
  JSON.parse(readFileSync(new URL(`../db-fixes/${file}`, import.meta.url), "utf8")).edits;

describe("scan errors found by /praetor", () => {
  // Checks every corrected word on the page itself: a learner who reads "Abi, Indis me" learns a
  // word that does not exist, and an earlier fix that runs again could bring one back.
  it("stay corrected on the word page", () => {
    for (const [key, before, after] of editsOf("0071-praetor-first-batch.json")) {
      const page = JSON.stringify(loadWord(key));
      assert.ok(!page.includes(before), `${key}: ${before}`);
      assert.ok(page.includes(after), `${key}: ${after}`);
    }
  });

  // Checks 0072 to 0075 in the database, since some of its words stand in notes the page replaces with the
  // printed opening line.
  it("stay corrected in the dictionary text", () => {
    const texts = dictionaryDb.prepare(
      `SELECT sense_text AS text FROM senses WHERE entry_key = ?1
       UNION ALL SELECT header FROM lewis_short_headers WHERE entry_key = ?1
       UNION ALL SELECT main_notes FROM entries WHERE entry_key = ?1`,
    );
    for (const [key, before, after] of [
      ...editsOf("0072-praetor-second-batch.json"),
      ...editsOf("0073-praetor-third-batch.json"),
      ...editsOf("0074-praetor-fourth-batch.json"),
      ...editsOf("0075-praetor-fifth-batch.json"),
    ]) {
      const text = (texts.all(key) as { text: string | null }[]).map((row) => row.text ?? "").join("\n");
      assert.ok(!text.replaceAll(after, "").includes(before), `${key}: ${before}`);
    }
  });

  // Checks that the noun adhortatus, ūs, is not declined as an adjective.
  it("shows adhortatus as a fourth-declension noun", () => {
    const word = loadWord("adhortatus")?.word;
    assert.equal(word?.partOfSpeech, "noun");
    assert.equal(word?.declension, 4);
  });

  // Checks that a word printed at the end of another article has its own page, and has left the other.
  it("gives aciscularius its own entry", () => {
    assert.match(JSON.stringify(loadWord("aciscularius")?.lewisShort), /stone-cutter/);
    assert.doesNotMatch(JSON.stringify(loadWord("acisculus")?.lewisShort), /stone-cutter/);
  });

  // Checks the same for two words of the third batch, and that the darnel aera did not replace the
  // other aera, a number in a reckoning.
  it("gives agonistarcha and the darnel aera their own entries", () => {
    assert.match(JSON.stringify(loadWord("agonistarcha")?.lewisShort), /superintendent of public games/);
    assert.doesNotMatch(JSON.stringify(loadWord("agonista")?.lewisShort), /superintendent/);
    assert.match(JSON.stringify(loadWord("aera2")?.lewisShort), /darnel/);
    assert.match(JSON.stringify(loadWord("aera")?.lewisShort), /reckoning/);
    assert.doesNotMatch(JSON.stringify(loadWord("aer")?.lewisShort), /darnel/);
  });

  // Checks that the declension built from the scan's "amasiunculus, a" is gone.
  it("gives amasiunculus its genitive", () => {
    assert.equal(loadWord("amasiunculus")?.word.principal, "ămāsĭuncŭlus, ămāsĭuncŭli");
  });

  // Checks the fourth batch's words that were filed wrongly: ancisus stood under the pointer ancipes,
  // and aquilifer showed a genitive with a long e that does not exist.
  it("gives ancisus its own entry and aquilifer its genitive", () => {
    assert.match(JSON.stringify(loadWord("ancisus2")?.lewisShort), /Cut around or away/);
    assert.equal(loadWord("ancipes")?.reference?.target, "anceps");
    assert.match(loadWord("aquilifer")?.word.principal ?? "", /fĕri$/);
  });

  // Checks the fifth batch: astronomia was filed as "astroonomia", argyrocorinthius stood at the end of
  // argyritis, and definitions opened with a bare "id.,".
  it("files astronomia and argyrocorinthius under their own spelling, and starts definitions with a meaning", () => {
    assert.match(loadWord("astronomia")?.word.principal ?? "", /^astrŏnŏmĭa/);
    assert.equal(loadWord("astroonomia"), null);
    assert.match(JSON.stringify(loadWord("argyrocorinthius")?.lewisShort), /Made of Corinthian brass/);
    const bare = dictionaryDb.prepare("SELECT entry_key FROM senses WHERE sense_text LIKE 'id., %'").all();
    assert.deepEqual(bare, []);
  });

  // Checks that no definition shows "!*?", the import's leftover for a printed pointing hand.
  it("leaves no lost sign in any definition", () => {
    const row = dictionaryDb.prepare("SELECT COUNT(*) AS n FROM senses WHERE instr(sense_text, '!*?')").get();
    assert.equal((row as { n: number }).n, 0);
  });

  // Checks 0085 in the definitions: its misreadings and its words broken at the end of a printed line.
  it("keeps the words that 0085 rejoined whole", () => {
    const senses = dictionaryDb.prepare("SELECT sense_text AS text FROM senses WHERE entry_key = ?");
    for (const [key, before] of editsOf("0085-praetor-source-comparison.json")) {
      const text = (senses.all(key) as { text: string | null }[]).map((row) => row.text ?? "").join("\n");
      assert.ok(!text.includes(before), `${key}: ${before}`);
    }
  });

  // Checks that the letter A shows its whole article, not one definition of it, and that the page of
  // Arethusa has the town in Macedonia, between the lake and the town in Syria.
  it("shows the whole of the articles A and Arethusa", () => {
    const page = JSON.stringify(loadWord("A1")?.lewisShort);
    for (const text of ["The first letter of the Latin alphabet", "contāmino", "caedo, cecīdi", "littera salutaris"])
      assert.ok(page.includes(text), text);
    assert.deepEqual(
      loadWord("Arethusa")
        ?.lewisShort.slice(3, 6)
        .map((sense) => sense.text?.slice(0, 19)),
      ["A lake in Armenia M", "A town in Macedonia", "A town in Syria, on"],
    );
  });

  // Checks that the opening lines 0064 writes stay right: an editor's notice stood in that of Aethiops,
  // and Allobrox had the genitive "ăgis".
  it("opens Aethiops and Allobrox as printed, and names second spellings", () => {
    assert.match(loadWord("Aethiops")?.lewisShortHeader ?? "", /^Aethĭŏps \(i long/);
    assert.match(loadWord("Allobrox")?.lewisShortHeader ?? "", /ŏgis/);
    assert.match(loadWord("primipilaris")?.lewisShortHeader ?? "", /prīmōpīlāris/);
    assert.match(loadWord("Telmessus")?.lewisShortHeader ?? "", /Telmissus/);
  });

  // Checks that names whose articles also give an adjective are nouns with a genitive.
  it("files Greek names as nouns", () => {
    for (const key of ["Aesar", "Archimedes", "Aristoteles", "Cleanthes", "Dolopes", "Empedocles", "Ganymedes"].concat([
      "Geryon",
      "Macedones",
      "Orontes",
      "Serapis",
      "Syrtis",
      "Thales",
      "Therapnae",
      "Theseus",
    ])) {
      const word = loadWord(key)?.word;
      assert.equal(word?.partOfSpeech, "noun", key);
      assert.ok(word?.principal, key);
    }
  });
});
