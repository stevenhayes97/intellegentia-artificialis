// db-fixes 0014, 0064, and 0065: what the full scan of the word pages repaired stays repaired.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadWord, type SenseNode } from "./dictionary/word.ts";

const page = (key: string) => {
  const found = loadWord(key);
  assert.ok(found, `${key} has no entry`);
  return found;
};
const flatten = (nodes: SenseNode[]): string[] => nodes.flatMap((node) => [node.text, ...flatten(node.children)]);

describe("Lewis & Short opening line", () => {
  // Checks that an article's first line (forms, etymology) is on the page when the senses leave it out.
  // The import dropped it, and with it the only place some pages name the Greek source or a variant form.
  it("is restored where the senses left it out", () => {
    assert.match(page("lautumiae").lewisShortHeader ?? "", /λατομία/);
  });

  // Checks that an entry whose senses hold the whole article has no separate opening line.
  // Showing it anyway would print the same words twice.
  it("is null where the senses already hold it", () => {
    assert.equal(page("rosa").lewisShortHeader, null);
  });
});

describe("pronunciation with checked vowel lengths", () => {
  // Checks the respelling of words whose Lewis & Short marks left out or misprinted a vowel length.
  // A wrong length moves the stress or changes the vowel a learner says aloud.
  it("uses the reviewed lengths", () => {
    for (const [key, simplified] of [
      ["suavis", /^SWAH-/],
      ["consuetudo", /TOO-doh$/],
      ["colubra", /^KO-/],
    ] as const) {
      const guide = page(key).pronunciation;
      assert.equal(guide?.source, "gaffiot", key);
      assert.match(guide?.simplified ?? "", simplified, key);
    }
  });

  // Checks that Greek names in -eus have a diphthong (Or-pheus, two syllables).
  // Read as two vowels, the name gains a syllable and the stress moves.
  it("reads the Greek ending -eus as one syllable", () => {
    assert.equal(page("Orpheus").pronunciation?.simplified.split("-").length, 2);
  });
});

describe("principal parts of nouns that do not build on their nominative", () => {
  // Checks jusjurandum (both halves decline) and Juppiter (Jovis is a word, not an ending).
  // Gluing the genitive to the nominative produced forms that do not exist.
  it("shows the real genitive", () => {
    assert.match(page("jusjurandum").word.principal ?? "", /iūrisiūrandi/);
    // A capitalized ending on an ordinary word is not a whole genitive.
    assert.doesNotMatch(page("procreatrix").word.principal ?? "", /, Icis/);
    assert.match(page("Juppiter").word.principal ?? "", /^\S+, [IJ][oŏ]vis/u);
  });
});

describe("comparatives that point to their positive", () => {
  // Checks that the comparatives whose definitions were rewritten still say which adjective they belong to.
  // Their Lewis & Short article is only that pointer, so without it the page would be empty.
  it("keep their cross-reference", () => {
    for (const key of ["exterior", "inferior", "superior", "major", "pejor", "citerior", "ulterior"]) {
      const found = page(key);
      assert.ok(found.reference || flatten(found.lewisShort).some((text) => text.trim()), key);
    }
  });
});
