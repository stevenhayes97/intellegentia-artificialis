import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import { suggestWords } from "./dictionary/suggest.ts";
import { loadWord } from "./dictionary/word.ts";

describe("entry references (db-fixes/0052)", () => {
  // Checks that a spelling-variant pointer carries its target on the word page.
  // abjicio's entry is only "v. abicio"; students need the link, not a blank definition.
  it("marks a pointer entry with its target", () => {
    assert.deepEqual(loadWord("abjicio", "j")?.reference, {
      relation: "see",
      target: "abicio",
      targetKey: "abicio",
      detail: null,
    });
  });

  // Checks that a homograph number in the pointer picks the right entry ("v. 2. Curio").
  it("resolves a numbered homograph", () => {
    assert.equal(loadWord("Curionianus")?.reference?.targetKey, "Curio2");
  });

  // Checks that a false reading is marked, never given a target, and carries Lewis & Short's own line
  // (the word page shows no other text for it). acclamito is a misreading in Plautus, not a Latin verb.
  it("marks a false reading without a target", () => {
    assert.deepEqual(loadWord("acclamito")?.reference, {
      relation: "spurious",
      target: null,
      targetKey: null,
      detail: "acclāmĭto, āre, a false read. in Plaut. Am. 3, 2, 3, for occlamitat.",
    });
  });

  // Checks that a "Fin." stub still unresolved points to the end of its parent article, and that one
  // db-fix 0051 filled in (acerbe) is no longer marked: the derived table follows the senses.
  it("marks unresolved Fin. stubs only", () => {
    assert.equal(loadWord("acre")?.reference?.relation, "see_end");
    assert.equal(loadWord("acre")?.reference?.targetKey, "acer2");
    assert.equal(loadWord("acerbe")?.reference, null);
  });

  // Checks that an "Init." stub is read as the tail of its pointer: Lewis & Short prints "glădĭum,
  // ii, n., v. gladius init." (see the start of gladius), and the source split it into notes
  // "v. gladius" and a lone sense "Init.", which the word page showed as the whole entry.
  it("marks Init. and Med. stubs as pointers with their place", () => {
    assert.deepEqual(loadWord("gladium")?.reference, {
      relation: "see",
      target: "gladius",
      targetKey: "gladius",
      detail: "init.",
    });
    // A section in the notes and the stub together: "heic, v. hic, III. 2" + "Init.".
    assert.equal(loadWord("heic")?.reference?.detail, "III. 2 init.");
    // A stub with a second place: "v. caelum" + "Init. and I. 2.".
    assert.equal(loadWord("caelus")?.reference?.detail, "init. and I. 2.");
    // "aula, = olla, q. v." + "Init." stays an equation.
    assert.equal(loadWord("aula2")?.reference?.relation, "same_as");
    // No single-sense "Init." or "Med." stub is left as a see_end, which would say "near the end".
    const wrong = dictionaryDb
      .prepare(
        `SELECT r.entry_key FROM entry_references r JOIN senses s USING (entry_key)
          WHERE r.relation = 'see_end' AND (s.sense_text LIKE 'Init.%' OR s.sense_text LIKE 'Med.%')`,
      )
      .all();
    assert.deepEqual(wrong, []);
  });

  // Checks that "P. a. fin." is read as a place too ("altē, adv., v. alo, P. a. fin."), and that a
  // pointer with words of its own keeps them on the page: alid is an old form of aliud.
  it("marks the pointers whose place or wording the patterns missed", () => {
    assert.deepEqual(loadWord("alte")?.reference, {
      relation: "see",
      target: "alo",
      targetKey: "alo",
      detail: "P. a. fin.",
    });
    assert.equal(loadWord("alid")?.reference?.targetKey, "alius2");
    assert.match(loadWord("alid")?.lewisShort[0]?.text ?? "", /for aliud/);
    // "V. the foll. art. fin.": the neighbor in the printed book.
    assert.deepEqual(loadWord("demolio")?.reference, {
      relation: "see",
      target: "demolior",
      targetKey: "demolior",
      detail: "fin.",
    });
    // No entry is left whose only text is a place, with no link to the article it means.
    const lost = dictionaryDb
      .prepare(
        `SELECT s.entry_key FROM senses s LEFT JOIN entry_references r USING (entry_key)
          WHERE r.entry_key IS NULL AND length(s.sense_text) < 25
            AND (s.sense_text LIKE 'Fin.%' OR s.sense_text LIKE 'Init.%' OR s.sense_text LIKE 'Med.%'
                 OR s.sense_text LIKE 'P%a. fin%' OR s.sense_text LIKE 'Ad fin%' OR s.sense_text LIKE 'V.facio fin.'
                 OR s.sense_text = 'Fin')
            AND (SELECT COUNT(*) FROM senses x WHERE x.entry_key = s.entry_key) = 1`,
      )
      .all();
    assert.deepEqual(lost, []);
  });

  // Checks that real words are not marked, including ones that only mention a false reading of
  // another passage in their senses (insalutaris: "also a false read. for salutare").
  it("leaves real words unmarked", () => {
    for (const key of ["amo", "fortis", "insalutaris", "scrobis", "suffarcino"]) {
      assert.equal(loadWord(key)?.reference, null, key);
    }
  });

  // Checks that search suggestions carry the same marker as the word page.
  it("marks suggestions", () => {
    const match = suggestWords("abjicio", "j").matches.find((item) => item.key === "abjicio");
    assert.equal(match?.reference?.relation, "see");
    assert.equal(suggestWords("amo").matches.find((item) => item.key === "amo")?.reference, null);
  });

  // Checks the table's invariants: every target_key is a real entry other than the entry itself,
  // and only cross-references have a target.
  it("keeps targets consistent", () => {
    const bad = dictionaryDb
      .prepare(
        `SELECT r.entry_key FROM entry_references r
          LEFT JOIN entries t ON t.entry_key = r.target_key
          WHERE (r.target_key IS NOT NULL AND (t.entry_key IS NULL OR r.target_key = r.entry_key))
             OR ((r.relation = 'spurious') <> (r.target IS NULL))`,
      )
      .all();
    assert.deepEqual(bad, []);
  });
});
