import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ladderCoverage, ladderCoverageLog } from "./vocabulary-coverage.ts";

const ARMY =
  "Cum dux audivisset hostes castra movisse, ponte celeriter facto milites trans flumen duxit ut oppidum occuparent.";

describe("ladderCoverage", () => {
  it("finds nothing to report in the rules' own examples at their level", () => {
    const examples: Array<[string, "beginner" | "elementary" | "intermediate" | "advanced"]> = [
      ["Marcus in villa habitat. Marcus canem habet. Canis est magnus.", "beginner"],
      ["Mercator pueris fabulam de navibus narrabat.", "elementary"],
      [
        "Marcus et Iulia in villa avi habitabant. Cotidie in hortum ambulabant et flores carpebant. Cras cum patre ad urbem ibunt.",
        "elementary",
      ],
      ["Postquam mercator ad portum venit, nautas qui naves parabant salutavit.", "intermediate"],
      [ARMY, "advanced"],
    ];
    for (const [text, level] of examples) {
      const coverage = ladderCoverage(text, level);
      assert.deepEqual(coverage.aboveLevel, [], text);
      assert.deepEqual(coverage.offLadder, [], text);
      assert.deepEqual(coverage.unresolved, [], text);
    }
  });

  it("reports words from a later level with the unit that introduces them", () => {
    const coverage = ladderCoverage(ARMY, "beginner");
    assert.equal(coverage.ceiling, 6);
    const found = Object.fromEntries(coverage.aboveLevel.map((w) => [w.word, `${w.lemma}@${w.unit}`]));
    assert.equal(found.dux, "dux@13");
    assert.equal(found.duxit, "duco@7");
    assert.equal(found.occuparent, "occupo@13");
    assert.equal(found.movisse, "moveo@7");
    assert.equal(found.flumen, undefined, "flumen is a beginner word");
  });

  it("reports words that are on no unit of the ladder", () => {
    const coverage = ladderCoverage("Senex in triclinio cenat.", "advanced");
    assert.deepEqual(coverage.offLadder, [{ word: "triclinio", lemmas: ["triclinium"] }]);
  });

  it("counts function words, irregular verbs, and the forms the tables leave out as known", () => {
    const text =
      "Ego eum video. Illa mihi librum dat. Puella laete ridet. Pueri currentes clamant. Possumus ire. Noli timere. Vult ambulare.";
    const coverage = ladderCoverage(text, "beginner");
    assert.deepEqual(coverage.aboveLevel, []);
    assert.deepEqual(coverage.offLadder, []);
    assert.deepEqual(coverage.unresolved, []);
  });

  it("matches adverbs to their adjectives", () => {
    const coverage = ladderCoverage("Agricola fortiter laborat.", "beginner");
    assert.deepEqual(coverage.aboveLevel, [{ word: "fortiter", lemma: "fortis", unit: 12 }]);
    assert.deepEqual(ladderCoverage("Agricola fortiter laborat.", "elementary").aboveLevel, []);
  });

  it("leaves personal and place names alone", () => {
    const coverage = ladderCoverage("Quintus Romae habitat. Iulia Athenis erat.", "beginner");
    assert.deepEqual(coverage.aboveLevel, []);
    assert.deepEqual(coverage.offLadder, []);
  });

  it("does not report lemmas the student asked for", () => {
    const text = "Elephantus in horto stat.";
    assert.equal(ladderCoverage(text, "beginner").aboveLevel.length, 1);
    assert.deepEqual(ladderCoverage(text, "beginner", { studentLemmas: ["elephantus"] }).aboveLevel, []);
  });

  it("counts each distinct word once", () => {
    const coverage = ladderCoverage("Miles currit. Miles clamat. Milites rident.", "beginner");
    assert.deepEqual(
      coverage.aboveLevel.map((w) => w.word),
      ["miles", "milites"],
    );
  });
});

describe("ladderCoverageLog", () => {
  it("summarizes a passage in flat log fields", () => {
    const fields = ladderCoverageLog(
      ["Philosophus de virtute disputat.", "Senex in triclinio cenat."],
      { difficulty: "beginner" },
      { number: 2, title: "Domus et hortus" },
    );
    assert.equal(fields.unit, "2 Domus et hortus");
    assert.equal(fields.themed, false);
    assert.equal(fields.studentVocabulary, false);
    assert.equal(fields.aboveLevelCount, 5);
    assert.equal(fields.offLadderCount, 1);
    assert.match(String(fields.aboveLevel), /philosophus=philosophus@20/);
    assert.equal(fields.offLadder, "triclinio=triclinium");
    for (const value of Object.values(fields)) {
      assert.ok(value === null || ["string", "number", "boolean"].includes(typeof value));
    }
  });

  it("notes a theme and the student's vocabulary, which may leave the ladder", () => {
    const fields = ladderCoverageLog(["Elephantus currit."], {
      difficulty: "beginner",
      theme: "the circus",
      vocabulary: "elephantus, leo",
    });
    assert.equal(fields.unit, null);
    assert.equal(fields.themed, true);
    assert.equal(fields.studentVocabulary, true);
    assert.equal(fields.aboveLevelCount, 0);
  });
});
