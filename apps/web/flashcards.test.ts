import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  defaultFlashcardSettings,
  flashcardGrammar,
  flashcardLatin,
  flashcardQuery,
  flashcardSettingsProblem,
  readFlashcardDeck,
  readFlashcardThemes,
  type Flashcard,
} from "./src/flashcards.ts";

const puella: Flashcard = {
  key: "puella",
  english: "girl",
  part: "noun",
  speech: "noun",
  forms: ["puella", "puellae"],
  declension: 1,
  conjugation: null,
  irregular: false,
  gender: "feminine",
  pronunciation: "pu-EHL-lah",
  unit: 1,
};

function grammarText(card: Flashcard): string {
  return flashcardGrammar(card)
    .map((part) => (part.numeral ? `${part.label} ${part.numeral}` : part.label))
    .join(" · ");
}

describe("flashcard settings", () => {
  // Checks the form defaults the user asked for: 25 cards, declensions I and II, every part of speech, English first.
  it("defaults to 25 cards, declensions I and II, and every part of speech", () => {
    const settings = defaultFlashcardSettings();
    assert.equal(settings.count, 25);
    assert.deepEqual(settings.declensions, [1, 2]);
    assert.deepEqual(settings.parts, [
      "noun",
      "verb",
      "adjective",
      "adverb",
      "pronoun",
      "preposition",
      "conjunction",
      "numeral",
    ]);
    assert.deepEqual(settings.conjugations, ["1", "2", "3", "4", "irregular"]);
    assert.equal(settings.format, "english-first");
    assert.equal(flashcardSettingsProblem(settings), null);
  });

  // Checks that the query sends every setting, with empty lists kept, so the API draws nothing of an unticked kind.
  it("builds the API query", () => {
    const query = new URLSearchParams(
      flashcardQuery({ ...defaultFlashcardSettings(), declensions: [], theme: "unit:3" }),
    );
    assert.equal(query.get("count"), "25");
    assert.equal(query.get("theme"), "unit:3");
    assert.equal(query.get("declensions"), "");
    assert.equal(query.get("conjugations"), "1,2,3,4,irregular");
  });

  // Checks that the form refuses a deck that could never have cards, and an out-of-range length.
  it("explains settings that cannot make a deck", () => {
    const base = defaultFlashcardSettings();
    assert.match(flashcardSettingsProblem({ ...base, count: 0 }) ?? "", /length/);
    assert.match(flashcardSettingsProblem({ ...base, count: 101 }) ?? "", /length/);
    assert.match(flashcardSettingsProblem({ ...base, parts: [] }) ?? "", /part of speech/);
    assert.match(flashcardSettingsProblem({ ...base, parts: ["noun"], declensions: [] }) ?? "", /declension/);
    assert.match(flashcardSettingsProblem({ ...base, parts: ["verb"], conjugations: [] }) ?? "", /conjugation/);
    assert.equal(flashcardSettingsProblem({ ...base, parts: ["verb"], declensions: [] }), null);
  });
});

describe("flashcard backs", () => {
  // Checks the back of a card for each kind of word: forms joined with slashes, then declension, gender, or conjugation.
  it("formats the grammar line for nouns, verbs, adjectives, and other words", () => {
    assert.equal(flashcardLatin(puella), "puella / puellae");
    assert.equal(grammarText(puella), "declension I · feminine");
    const amo = {
      ...puella,
      part: "verb" as const,
      forms: ["amo", "amare", "amavi", "amatum"],
      declension: null,
      gender: null,
      conjugation: 1,
    };
    assert.equal(flashcardLatin(amo), "amo / amare / amavi / amatum");
    assert.equal(grammarText(amo), "conjugation I");
    assert.equal(grammarText({ ...amo, conjugation: null, irregular: true }), "irregular verb");
    const bonus = { ...puella, part: "adjective" as const, forms: ["bonus", "bona", "bonum"], gender: null };
    assert.equal(grammarText(bonus), "adjective, declension I/II");
    assert.equal(grammarText({ ...bonus, declension: 3 }), "adjective, declension III");
    assert.equal(
      grammarText({ ...puella, part: "conjunction", speech: "conjunction", declension: null, gender: null }),
      "conjunction",
    );
  });

  // Checks that the reader keeps good cards, drops malformed ones, and reads the theme list.
  it("reads the API responses", () => {
    const deck = readFlashcardDeck({
      ok: true,
      available: 40,
      cards: [puella, { key: "x" }, { ...puella, part: "interjection" }],
    });
    assert.deepEqual(deck, { cards: [puella], available: 40 });
    assert.equal(readFlashcardDeck({ ok: false }), null);
    const themes = readFlashcardThemes({
      ok: true,
      themes: [{ unit: 1, level: "beginner", title: "Familia", topic: "the family", cards: 40 }, { unit: "x" }],
    });
    assert.deepEqual(themes, [{ unit: 1, level: "beginner", title: "Familia", topic: "the family", cards: 40 }]);
  });
});

describe("flashcard page copy", () => {
  // Checks the project rule that the UI uses no em dashes.
  it("has no em dashes", () => {
    for (const file of ["src/Flashcards.svelte", "src/flashcards.ts"]) {
      assert.ok(!readFileSync(new URL(file, import.meta.url), "utf8").includes("—"), file);
    }
  });
});
