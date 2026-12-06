import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  joinPassageText,
  mergeGeneratedPassage,
  splitMultiSentenceItems,
  splitSentenceText,
} from "./passage.ts";
import type { Sentence } from "./magister.ts";

const base: Omit<Sentence, "sourceText" | "referenceTranslation" | "hints"> = {
  id: "sent_a",
  sourceLanguage: "en",
  targetLanguage: "la",
  difficulty: "beginner",
};

describe("joinPassageText", () => {
  it("joins trimmed sentences with spaces", () => {
    assert.equal(joinPassageText(["One.", " Two. ", ""]), "One. Two.");
  });
});

describe("mergeGeneratedPassage", () => {
  it("returns a single item unchanged", () => {
    const one: Sentence = {
      ...base,
      sourceText: "Hello.",
      referenceTranslation: "Salve.",
      hints: ["greeting"],
    };
    assert.deepEqual(mergeGeneratedPassage([one]), [one]);
  });

  it("merges multiple sentences into one passage", () => {
    const merged = mergeGeneratedPassage([
      {
        ...base,
        id: "sent_1",
        sourceText: "The girl walks.",
        referenceTranslation: "Puella ambulat.",
        hints: ["nominative"],
        theme: "forum",
      },
      {
        ...base,
        id: "sent_2",
        sourceText: "She sees the forum.",
        referenceTranslation: "Forum videt.",
        hints: ["nominative", "accusative"],
      },
    ]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0]?.sourceText, "The girl walks. She sees the forum.");
    assert.equal(merged[0]?.referenceTranslation, "Puella ambulat. Forum videt.");
    assert.deepEqual(merged[0]?.hints, ["nominative", "accusative"]);
    assert.equal(merged[0]?.theme, "forum");
    assert.equal(merged[0]?.id, "sent_1_passage");
  });
});

describe("splitSentenceText", () => {
  it("splits at sentence ends followed by a capital", () => {
    assert.deepEqual(splitSentenceText("Mars is a god. He is in the stable."), [
      "Mars is a god.",
      "He is in the stable.",
    ]);
    assert.deepEqual(splitSentenceText('Videsne equum? Marcus "Video!" clamat.'), [
      "Videsne equum?",
      'Marcus "Video!" clamat.',
    ]);
  });

  it("keeps abbreviations, initials, and lowercase continuations together", () => {
    assert.deepEqual(splitSentenceText("Mr. Smith sees St. Paul."), ["Mr. Smith sees St. Paul."]);
    assert.deepEqual(splitSentenceText("M. Tullius Cicero speaks."), ["M. Tullius Cicero speaks."]);
    assert.deepEqual(splitSentenceText("He waits... and then runs."), ["He waits... and then runs."]);
    assert.deepEqual(splitSentenceText("With sheep* (plural)."), ["With sheep* (plural)."]);
  });
});

describe("splitMultiSentenceItems", () => {
  it("splits an item holding two sentences when both sides line up", () => {
    const split = splitMultiSentenceItems([
      {
        ...base,
        id: "sent_mars",
        sourceText: "Mars is a god. He is in the stable.",
        referenceTranslation: "Mars est deus. In stabulo est.",
        hints: ["deus"],
      },
      {
        ...base,
        id: "sent_horse",
        sourceText: "Now he sees a big horse.",
        referenceTranslation: "Nunc equum magnum videt.",
        hints: ["equus"],
      },
    ]);
    assert.deepEqual(
      split.map((s) => [s.id, s.sourceText, s.referenceTranslation]),
      [
        ["sent_mars", "Mars is a god.", "Mars est deus."],
        ["sent_mars_2", "He is in the stable.", "In stabulo est."],
        ["sent_horse", "Now he sees a big horse.", "Nunc equum magnum videt."],
      ],
    );
  });

  it("leaves an item whole when the two sides do not line up", () => {
    const item: Sentence = {
      ...base,
      sourceText: "Mars is a god. He is in the stable.",
      referenceTranslation: "Mars deus in stabulo est.",
      hints: [],
    };
    assert.deepEqual(splitMultiSentenceItems([item]), [item]);
  });
});
