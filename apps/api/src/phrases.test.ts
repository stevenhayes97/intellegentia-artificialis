import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mottoForGrade, PERFECT_MOTTOS, pickMotto } from "./phrases.ts";

describe("mottoForGrade", () => {
  // Checks that mostly_correct and partial grades pick from the close-but-not-quite mottos, using the random source to choose.
  // These mottos encourage a student who nearly got it, and they must match the verdict.
  it("returns a close-but-not-quite motto for mostly_correct and partial", () => {
    assert.deepEqual(mottoForGrade({ verdict: "mostly_correct", score: 8 }, () => 0), {
      latin: "Nīl dēspērandum",
      english: "Never despair",
    });
    assert.deepEqual(mottoForGrade({ verdict: "mostly_correct", score: 8 }, () => 0.99), {
      latin: "Ad astra per aspera",
      english: "To the stars through hardship",
    });
    assert.deepEqual(mottoForGrade({ verdict: "partial", score: 5 }, () => 0), {
      latin: "Nīl dēspērandum",
      english: "Never despair",
    });
  });

  // Checks the list of perfect-score mottos and that a correct grade of 10 picks from them.
  // The triumph mottos are the reward for a perfect answer, so the list and the selection are both fixed here.
  it("reserves triumph mottos for a perfect score", () => {
    assert.deepEqual(
      PERFECT_MOTTOS.map((motto) => motto.latin),
      ["Vīcistī!", "Optimē fēcistī!", "Rem acū tetigistī!", "Vēnistī, vīdistī, vīcistī!", "Triumphum meruistī!", "Iō triumphe!", "Ad astra"],
    );
    assert.deepEqual(mottoForGrade({ verdict: "correct", score: 10 }, () => 0), PERFECT_MOTTOS[0]);
    assert.deepEqual(mottoForGrade({ verdict: "correct", score: 10 }, () => 0.99), PERFECT_MOTTOS[PERFECT_MOTTOS.length - 1]);
  });

  // Checks that a correct grade of 9 gets no motto.
  // Triumph mottos are only for a perfect score, so a 9 must not be celebrated as one.
  it("does not use the perfect-score mottos for a 9", () => {
    assert.equal(mottoForGrade({ verdict: "correct", score: 9 }, () => 0), null);
  });

  // Checks that incorrect and needs_attempt grades get no motto.
  // These verdicts have no mottos yet, and showing a cheerful one after a wrong or missing answer would be confusing.
  it("returns null when that verdict has no mottos yet", () => {
    assert.equal(mottoForGrade({ verdict: "incorrect", score: 2 }), null);
    assert.equal(mottoForGrade({ verdict: "needs_attempt", score: 0 }), null);
  });
});

describe("pickMotto", () => {
  // Checks that pickMotto chooses an entry from the list based on the random source.
  // Passing in the random source makes the choice predictable in tests while still varying for students.
  it("picks among mottos using the random source", () => {
    const options = [
      { latin: "Nīl dēspērandum", english: "Never despair" },
      { latin: "Mox", english: "Soon" },
    ];
    assert.deepEqual(pickMotto(options, () => 0), options[0]);
    assert.deepEqual(pickMotto(options, () => 0.99), options[1]);
  });

  // Checks that pickMotto returns null for an empty list.
  // A verdict with no mottos must give null rather than crash or return undefined.
  it("returns null for an empty list", () => {
    assert.equal(pickMotto([]), null);
  });
});
