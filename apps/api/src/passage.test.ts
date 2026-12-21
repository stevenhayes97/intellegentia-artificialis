import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fitPassageToCount,
  joinPassageText,
  mergeGeneratedPassage,
  splitMultiSentenceItems,
  splitSentenceText,
  stripSelfCorrections,
} from "./passage.ts";
import type { Sentence } from "./magister.ts";

const base: Omit<Sentence, "sourceText" | "referenceTranslation" | "hints"> = {
  id: "sent_a",
  sourceLanguage: "en",
  targetLanguage: "la",
  difficulty: "beginner",
};

describe("joinPassageText", () => {
  // Checks that passage sentences are trimmed, blanks are dropped, and the rest are joined with single spaces.
  // The joined passage is shown as one text, so stray spaces or empty pieces would look broken.
  it("joins trimmed sentences with spaces", () => {
    assert.equal(joinPassageText(["One.", " Two. ", ""]), "One. Two.");
  });
});

describe("mergeGeneratedPassage", () => {
  // Checks that a single generated item is returned unchanged.
  // There is nothing to merge, and changing its id or fields would break references to it.
  it("returns a single item unchanged", () => {
    const one: Sentence = {
      ...base,
      sourceText: "Hello.",
      referenceTranslation: "Salve.",
      hints: ["greeting"],
    };
    assert.deepEqual(mergeGeneratedPassage([one]), [one]);
  });

  // Checks that several generated sentences merge into one passage with joined English and Latin, combined unique hints, the first theme, and a _passage id.
  // Passages are graded as one piece, so both sides must line up and hints must not repeat.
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

describe("stripSelfCorrections", () => {
  // Checks that a long run of dots with no marker returns quickly: the ellipsis match starts only at the first dot of a run.
  it("stays linear on long runs of dots", () => {
    const text = `${".".repeat(50_000)} no`;
    const started = performance.now();
    assert.equal(stripSelfCorrections(text), text);
    assert.ok(performance.now() - started < 1000);
  });

  // Checks that the draft and its "... no:" marker go, from the start of the abandoned sentence, and the restart stays.
  // Magister writes straight into the JSON, so a change of mind mid-sentence can leave the draft in the passage.
  it("cuts an abandoned sentence and keeps the restart", () => {
    assert.equal(
      stripSelfCorrections(
        "The farmer has a big bull. The bull, which is thirsty... no: The bull, which the farmer loves, stands at the well. Now he drinks water.",
      ),
      "The farmer has a big bull. The bull, which the farmer loves, stands at the well. Now he drinks water.",
    );
  });

  // Checks the other marker shapes: em dash, chained words ("no, wait:"), "I mean", the Unicode ellipsis, and Latin "non".
  it("handles dashes, chained retractions, and Latin", () => {
    assert.equal(stripSelfCorrections("The dog\u2014no, wait: The dog sleeps."), "The dog sleeps.");
    assert.equal(stripSelfCorrections("Marcus runs... no, wait: Marcus walks."), "Marcus walks.");
    assert.equal(stripSelfCorrections("Iulia sees - I mean, Iulia hears the dog."), "Iulia hears the dog.");
    assert.equal(
      stripSelfCorrections("Puer currit. Canis qui\u2026 non: Canis quem puer amat dormit."),
      "Puer currit. Canis quem puer amat dormit.",
    );
  });

  // Checks that a retraction at the very end drops only the abandoned sentence.
  it("drops a trailing abandoned draft", () => {
    assert.equal(stripSelfCorrections("Marcus walks. The bull, which... no:"), "Marcus walks.");
  });

  // Checks that ordinary prose with an ellipsis, a dash, or a "No." answer is left exactly as written.
  // The repair must never eat a real sentence, so every marker needs an ellipsis or dash, a retraction word, punctuation, and a capital after.
  it("leaves ordinary prose alone", () => {
    for (const text of [
      "He waits... no one comes.",
      "The bull - no, the cow - drinks water.",
      "Is the bull thirsty... No. It is hungry.",
      "Is it a wolf... no! It is a dog.",
      "Marcus - non Iulia - ambulat.",
      "The farmer has a big bull.",
    ]) {
      assert.equal(stripSelfCorrections(text), text);
    }
  });
});

describe("splitSentenceText", () => {
  // Checks that text is split at a sentence end followed by a capital, including after ? and inside quoted speech.
  // The model sometimes puts two sentences in one item, and they have to be split before they can be counted.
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

  // Checks that abbreviations, initials, ellipses and the sheep* (plural) marker do not cause a split.
  // Splitting at those points would cut sentences in half and break the English to Latin pairing.
  it("keeps abbreviations, initials, and lowercase continuations together", () => {
    assert.deepEqual(splitSentenceText("Mr. Smith sees St. Paul."), ["Mr. Smith sees St. Paul."]);
    assert.deepEqual(splitSentenceText("M. Tullius Cicero speaks."), ["M. Tullius Cicero speaks."]);
    assert.deepEqual(splitSentenceText("He waits... and then runs."), ["He waits... and then runs."]);
    assert.deepEqual(splitSentenceText("With sheep* (plural)."), ["With sheep* (plural)."]);
  });
});

describe("splitMultiSentenceItems", () => {
  // Checks that an item holding two sentences on both sides is split into two items with matching English and Latin, and a new _2 id.
  // Each sentence should be its own exercise, so a combined item must be split when the halves clearly match.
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

  // Checks that an item is left whole when the English and Latin have a different number of sentences.
  // Splitting when the sides do not line up would pair the wrong English with the wrong Latin.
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

describe("fitPassageToCount", () => {
  const item = (id: string, sourceText: string, referenceTranslation: string): Sentence => ({
    ...base,
    id,
    sourceText,
    referenceTranslation,
    hints: [id],
  });

  // Checks that when there is one sentence too many, it is joined to its neighbour with and/et instead of being dropped, and the hints are combined.
  // Dropping a sentence could remove part of the story, so joining keeps all the content in the requested count.
  it("joins the extra sentence onto a neighbour instead of dropping it", () => {
    const fitted = fitPassageToCount(
      [
        item("s1", "Mars is a god.", "Mars est deus."),
        item("s2", "He is in the stable.", "In stabulo est."),
        item("s3", "Now he sees a big horse.", "Nunc equum magnum videt."),
      ],
      2,
    );
    assert.deepEqual(
      fitted.map((s) => [s.sourceText, s.referenceTranslation]),
      [
        ["Mars is a god and he is in the stable.", "Mars est deus et in stabulo est."],
        ["Now he sees a big horse.", "Nunc equum magnum videt."],
      ],
    );
    assert.deepEqual(fitted[0]?.hints, ["s1", "s2"]);
  });

  // Checks that joining keeps a name like Mars capitalized and uses a comma before but/sed.
  // A joined sentence must still read as natural English and Latin.
  it("keeps names capitalized and uses a comma before but / sed", () => {
    const fitted = fitPassageToCount(
      [item("s1", "The god is tired.", "Deus fessus est."), item("s2", "Mars sleeps.", "Mars dormit.")],
      1,
    );
    assert.equal(fitted.length, 1);
    assert.equal(fitted[0]?.sourceText, "The god is tired and Mars sleeps.");
    assert.equal(fitted[0]?.referenceTranslation, "Deus fessus est et Mars dormit.");

    const withBut = fitPassageToCount(
      [item("s1", "Mars sleeps.", "Mars dormit."), item("s2", "But Venus sings.", "Sed Venus cantat.")],
      1,
    );
    assert.equal(withBut[0]?.sourceText, "Mars sleeps, but Venus sings.");
    assert.equal(withBut[0]?.referenceTranslation, "Mars dormit, sed Venus cantat.");
  });

  // Checks that a question is not joined to another sentence, and that a sentence that still does not fit is dropped.
  // Joining a question with and would give an ungrammatical sentence, so dropping is the safer choice there.
  it("does not join a question, and drops what still does not fit", () => {
    const fitted = fitPassageToCount(
      [item("s1", "Where is Mars?", "Ubi est Mars?"), item("s2", "He sleeps.", "Dormit.")],
      1,
    );
    assert.deepEqual(
      fitted.map((s) => s.sourceText),
      ["Where is Mars?"],
    );
  });

  // Checks that a passage that already fits the count is left unchanged.
  // The fitting step must only act when there are too many sentences.
  it("leaves a passage that already fits alone", () => {
    const items = [item("s1", "Mars sleeps.", "Mars dormit.")];
    assert.deepEqual(fitPassageToCount(items, 2), items);
  });
});
