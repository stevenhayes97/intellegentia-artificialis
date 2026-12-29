import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { isRecognizedLatinForm } from "./dictionary/form-recognizer.ts";
import { loadWord } from "./dictionary/word.ts";

type SetPhrase = {
  latin: string;
  words: string[];
  literal: string;
  english: string;
  example: { latin: string; english: string };
  note?: string;
};

const phrases = JSON.parse(
  readFileSync(new URL("../../web/src/set-phrases.json", import.meta.url), "utf8"),
) as SetPhrase[];

/** A form the dictionary knows, alone or with -que (and) attached: noctesque. */
function isKnownLatin(word: string): boolean {
  return isRecognizedLatinForm(word) || (word.endsWith("que") && isRecognizedLatinForm(word.slice(0, -"que".length)));
}

// The word page's "Set phrases" section (apps/web/src/set-phrases.json).
describe("set phrases", () => {
  // Checks that each phrase is filed under exact dictionary entry keys, each once.
  // A phrase under a wrong key would never appear on any page.
  it("files every phrase under real entries", () => {
    for (const { latin, words } of phrases) {
      assert.ok(words.length > 0, latin);
      assert.equal(new Set(words).size, words.length, latin);
      for (const key of words) assert.equal(loadWord(key)?.word.key, key, `${latin}: ${key}`);
    }
  });

  // Checks that every word of the example sentences is a Latin form the dictionary knows.
  // This catches misspellings and invented forms before a learner copies them.
  it("uses only Latin forms the dictionary knows", () => {
    for (const { latin, example } of phrases) {
      for (const word of example.latin.replaceAll("*", "").match(/\p{L}+/gu) ?? []) {
        assert.ok(isKnownLatin(word), `${latin}: ${word}`);
      }
    }
  });

  // Checks that both sentences mark the phrase, end as sentences, and that no phrase or example repeats.
  // An unpaired asterisk would put the wrong words in bold.
  it("marks each phrase in a sentence of its own", () => {
    for (const { latin, example } of phrases) {
      for (const sentence of [example.latin, example.english]) {
        const parts = sentence.split("*");
        assert.ok(parts.length >= 3 && parts.length % 2 === 1, `${latin}: ${sentence}`);
        assert.match(sentence, /[.?]$/, `${latin}: ${sentence}`);
      }
    }
    assert.equal(new Set(phrases.map((phrase) => phrase.latin)).size, phrases.length);
    assert.equal(new Set(phrases.map((phrase) => phrase.example.latin)).size, phrases.length);
  });

  // Checks that no text shown to readers holds an em dash, which the site's copy rules forbid.
  it("has no em dashes", () => {
    assert.doesNotMatch(JSON.stringify(phrases), /\u2014/);
  });
});
