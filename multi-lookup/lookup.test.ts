import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lookup, RESULT_LIMIT } from "./lookup.ts";

const keys = (query: string) => lookup(query).rows.map((row) => row.key);

describe("multi-word lookup", () => {
  // Checks that inflected nouns and verbs, infinitives, participles, and gerunds included, list their dictionary word first.
  it("finds the word behind an inflected form", () => {
    for (const [form, key] of [
      ["agricolae", "agricola1"],
      ["regem", "rex1"],
      ["canis", "canis1"],
      ["amaverunt", "amo"],
      ["tulit", "fero"],
      ["videre", "video"],
      ["amare", "amo"],
      ["dare", "do1"],
      ["esse", "sum1"],
      ["loqui", "loquor"],
      ["amāvisse", "amo"],
      ["amantem", "amo"],
      ["amandum", "amo"],
      ["dicentes", "dico2"],
      ["euntem", "eo1"],
    ]) {
      assert.equal(keys(form)[0], key, form);
    }
    assert.ok(lookup("agricolae").rows[0].definitions.includes("farmer"));
  });

  // Checks English searches, with a plural, an article, or the "to" of an infinitive.
  it("finds Latin words from English", () => {
    assert.ok(keys("farmer").includes("agricola1"));
    assert.ok(keys("farmers").includes("agricola1"));
    assert.ok(keys("the farmer").includes("agricola1"));
    assert.equal(keys("to run")[0], "curro");
    assert.equal(keys("res publica")[0], "res");
  });

  // Checks that a word in both languages lists both readings, Latin first.
  it("lists both readings of a word that is Latin and English", () => {
    const matched = lookup("dare").rows.map((row) => `${row.key} ${row.matched}`);
    assert.equal(matched[0], "do1 Latin");
    assert.ok(matched.includes("audeo English"), matched.join(", "));
  });

  // Checks that letters inside another word ("ran" in grandmother) are not a match, and that blanks and symbols are safe.
  it("returns no rows when nothing is relevant", () => {
    for (const query of ["zzzq", "ran", "", "   ", "%", "<b>"]) assert.deepEqual(lookup(query).rows, [], query);
  });

  // Checks that a common word is cut to the limit and still reports how many there are.
  it("limits long lists", () => {
    const answer = lookup("run");
    assert.equal(answer.rows.length, RESULT_LIMIT);
    assert.ok(answer.total > RESULT_LIMIT);
  });
});
