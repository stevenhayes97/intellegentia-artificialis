import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MOTTOS, mottoForGrade, PERFECT_MOTTOS, pickMotto, type Verdict } from "./phrases.ts";

describe("mottoForGrade", () => {
  // Checks that mostly_correct and partial grades pick from the close-but-not-quite mottos, using the random source to choose.
  // These mottos encourage a student who nearly got it, and they must match the verdict.
  it("returns a close-but-not-quite motto for mostly_correct and partial", () => {
    assert.deepEqual(
      mottoForGrade({ verdict: "mostly_correct", score: 8 }, () => 0),
      {
        latin: "Nīl dēspērandum",
        english: "Never despair",
      },
    );
    assert.deepEqual(
      mottoForGrade({ verdict: "mostly_correct", score: 8 }, () => 0.3),
      {
        latin: "Ad astra per aspera",
        english: "To the stars through hardship",
      },
    );
    assert.deepEqual(
      mottoForGrade({ verdict: "partial", score: 5 }, () => 0),
      {
        latin: "Nīl dēspērandum",
        english: "Never despair",
      },
    );
  });

  // Checks the list of perfect-score mottos and that a correct grade of 10 picks from them.
  // The triumph mottos are the reward for a perfect answer, so the list and the selection are both fixed here.
  it("reserves triumph mottos for a perfect score", () => {
    assert.deepEqual(
      PERFECT_MOTTOS.map((motto) => motto.latin),
      [
        "Vīcistī!",
        "Optimē fēcistī!",
        "Rem acū tetigistī!",
        "Vēnistī, vīdistī, vīcistī!",
        "Triumphum meruistī!",
        "Iō triumphe!",
        "Ad astra",
        "Omne tulistī pūnctum!",
        "Palmam tulistī!",
      ],
    );
    assert.deepEqual(
      mottoForGrade({ verdict: "correct", score: 10 }, () => 0),
      PERFECT_MOTTOS[0],
    );
    assert.deepEqual(
      mottoForGrade({ verdict: "correct", score: 10 }, () => 0.99),
      PERFECT_MOTTOS[PERFECT_MOTTOS.length - 1],
    );
  });

  // Checks that a correct grade of 9 gets a near-perfect motto, never a perfect-score one.
  // Triumph mottos are only for a perfect score, so a 9 is praised with its own lines.
  it("gives a 9 a near-perfect motto, not a perfect-score one", () => {
    for (const r of [0, 0.5, 0.99]) {
      const motto = mottoForGrade({ verdict: "correct", score: 9 }, () => r);
      assert.ok(motto && MOTTOS.correct.includes(motto));
      assert.ok(!PERFECT_MOTTOS.includes(motto));
    }
  });

  // Checks that wrong answers and non-attempts each get a motto from their own list.
  // A low score gets a line about persevering and a non-attempt a nudge to begin, so the line fits how the student did.
  it("gives incorrect and needs_attempt grades their own mottos", () => {
    assert.deepEqual(
      mottoForGrade({ verdict: "incorrect", score: 2 }, () => 0),
      MOTTOS.incorrect[0],
    );
    assert.deepEqual(
      mottoForGrade({ verdict: "needs_attempt", score: 0 }, () => 0),
      MOTTOS.needs_attempt[0],
    );
  });
});

describe("motto data", () => {
  const verdicts: Verdict[] = ["correct", "mostly_correct", "partial", "incorrect", "needs_attempt"];
  const all = [...PERFECT_MOTTOS, ...verdicts.flatMap((verdict) => MOTTOS[verdict])];

  // Checks that every score band has at least one motto.
  // Each grade should show a line that matches its score.
  it("has mottos for every verdict", () => {
    for (const verdict of verdicts) {
      assert.ok(MOTTOS[verdict].length > 0, `${verdict} has no mottos`);
    }
  });

  // Checks that no motto repeats within a list and that the perfect list shares nothing with the others.
  // A repeat would skew the random pick, and sharing would let a lower score earn a perfect-score line.
  it("has no duplicates and keeps perfect mottos apart", () => {
    const perfect = new Set(PERFECT_MOTTOS.map((motto) => motto.latin));
    assert.equal(perfect.size, PERFECT_MOTTOS.length);
    for (const verdict of verdicts) {
      const latin = MOTTOS[verdict].map((motto) => motto.latin);
      assert.equal(new Set(latin).size, latin.length, `${verdict} repeats a motto`);
      assert.ok(!latin.some((entry) => perfect.has(entry)), `${verdict} reuses a perfect motto`);
    }
  });

  // Checks that every motto has Latin and English text and no em dash.
  // The UI text rules forbid em dashes, and an empty line would show a blank heading.
  it("has Latin and English text without em dashes", () => {
    for (const motto of all) {
      assert.ok(motto.latin.trim() && motto.english.trim(), JSON.stringify(motto));
      assert.ok(!motto.latin.includes("\u2014") && !motto.english.includes("\u2014"), motto.latin);
    }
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
    assert.deepEqual(
      pickMotto(options, () => 0),
      options[0],
    );
    assert.deepEqual(
      pickMotto(options, () => 0.99),
      options[1],
    );
  });

  // Checks that pickMotto returns null for an empty list.
  // A verdict with no mottos must give null rather than crash or return undefined.
  it("returns null for an empty list", () => {
    assert.equal(pickMotto([]), null);
  });
});
