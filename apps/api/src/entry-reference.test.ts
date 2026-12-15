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
