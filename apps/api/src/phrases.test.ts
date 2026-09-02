import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mottoForGrade, PERFECT_MOTTOS, pickMotto } from "./phrases.ts";

describe("mottoForGrade", () => {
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

  it("reserves triumph mottos for a perfect score", () => {
    assert.deepEqual(
      PERFECT_MOTTOS.map((motto) => motto.latin),
      ["Vae Victīs!", "Vīcimus!", "Iō triumphe!", "Veni, vidi, vici", "Ad astra"],
    );
    assert.deepEqual(mottoForGrade({ verdict: "correct", score: 10 }, () => 0), PERFECT_MOTTOS[0]);
    assert.deepEqual(mottoForGrade({ verdict: "correct", score: 10 }, () => 0.99), PERFECT_MOTTOS[4]);
  });

  it("does not use the perfect-score mottos for a 9", () => {
    assert.equal(mottoForGrade({ verdict: "correct", score: 9 }, () => 0), null);
  });

  it("returns null when that verdict has no mottos yet", () => {
    assert.equal(mottoForGrade({ verdict: "incorrect", score: 2 }), null);
    assert.equal(mottoForGrade({ verdict: "needs_attempt", score: 0 }), null);
  });
});

describe("pickMotto", () => {
  it("picks among mottos using the random source", () => {
    const options = [
      { latin: "Nīl dēspērandum", english: "Never despair" },
      { latin: "Mox", english: "Soon" },
    ];
    assert.deepEqual(pickMotto(options, () => 0), options[0]);
    assert.deepEqual(pickMotto(options, () => 0.99), options[1]);
  });

  it("returns null for an empty list", () => {
    assert.equal(pickMotto([]), null);
  });
});
