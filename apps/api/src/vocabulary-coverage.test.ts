import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Difficulty } from "./magister.ts";
import { ladderCoverage, ladderCoverageLog } from "./vocabulary-coverage.ts";

const ARMY =
  "Cum dux audivisset hostes castra movisse, ponte celeriter facto milites trans flumen duxit ut oppidum occuparent.";

describe("ladderCoverage", () => {
  // Checks that the example passages in the tutor rules report no words above their level, off the ladder, or unresolved.
  // If the rules' own examples broke the ladder, the model would learn to break it too, and the check itself would be wrong.
  it("finds nothing to report in the rules' own examples at their level", () => {
    const examples: Array<[string, Difficulty]> = [
      ["Marcus in villa habitat. Marcus canem habet. Canis est magnus.", "beginner"],
      ["Filia mercatoris ex oppido ad portum ambulabat.", "elementary"],
      [
        "Marcus et Iulia in villa avi habitabant. Cotidie in hortum ambulabant et flores carpebant. Heri cum patre ad urbem venerunt.",
        "elementary",
      ],
      ["Postquam mercator ad portum venit, nautas qui naves parabant salutavit.", "intermediate"],
      ["Nave parata, mercator nautis dixit tempestatem venire.", "upper-intermediate"],
      [ARMY, "advanced"],
    ];
    for (const [text, level] of examples) {
      const coverage = ladderCoverage(text, level);
      assert.deepEqual(coverage.aboveLevel, [], text);
      assert.deepEqual(coverage.offLadder, [], text);
      assert.deepEqual(coverage.unresolved, [], text);
    }
  });

  // Checks that an advanced passage checked at beginner level reports later-level words with their lemma and the unit that introduces them.
  // These reports show which words a passage used too early, so the lemma and unit must be right.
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

  // Checks that a word not on any unit of the ladder (triclinio) is reported as off the ladder with its lemma.
  // Words outside the ladder are the other kind of drift we want to measure.
  it("reports words that are on no unit of the ladder", () => {
    const coverage = ladderCoverage("Senex in triclinio cenat.", "advanced");
    assert.deepEqual(coverage.offLadder, [{ word: "triclinio", lemmas: ["triclinium"] }]);
  });

  // Checks that pronouns, irregular verbs, adverbs, participles and other forms not in the word tables count as known at beginner level.
  // Without this, ordinary sentences would be flagged full of false drift.
  it("counts function words, irregular verbs, and the forms the tables leave out as known", () => {
    const text =
      "Ego eum video. Illa mihi librum dat. Puella laete ridet. Pueri currentes clamant. Possumus ire. Noli timere. Vult ambulare.";
    const coverage = ladderCoverage(text, "beginner");
    assert.deepEqual(coverage.aboveLevel, []);
    assert.deepEqual(coverage.offLadder, []);
    assert.deepEqual(coverage.unresolved, []);
  });

  // Checks that an adverb (fortiter) is matched to its adjective (fortis) and its unit.
  // Adverbs are not listed separately on the ladder, so they must take the level of their adjective.
  it("matches adverbs to their adjectives", () => {
    const coverage = ladderCoverage("Agricola fortiter laborat.", "beginner");
    assert.deepEqual(coverage.aboveLevel, [{ word: "fortiter", lemma: "fortis", unit: 12 }]);
    assert.deepEqual(ladderCoverage("Agricola fortiter laborat.", "elementary").aboveLevel, []);
  });

  // Checks that personal and place names (Quintus, Roma, Iulia, Athenae) are not reported.
  // Names are not vocabulary to learn, and reporting them would hide the real drift.
  it("leaves personal and place names alone", () => {
    const coverage = ladderCoverage("Quintus Romae habitat. Iulia Athenis erat.", "beginner");
    assert.deepEqual(coverage.aboveLevel, []);
    assert.deepEqual(coverage.offLadder, []);
  });

  // Checks that a lemma the student asked for (elephantus) is not reported as above their level.
  // Student vocabulary overrides the ladder by design, so it is not drift.
  it("does not report lemmas the student asked for", () => {
    const text = "Elephantus in horto stat.";
    assert.equal(ladderCoverage(text, "beginner").aboveLevel.length, 1);
    assert.deepEqual(ladderCoverage(text, "beginner", { studentLemmas: ["elephantus"] }).aboveLevel, []);
  });

  // Checks that each distinct word form is reported once, even when it appears several times.
  // Counting repeats would inflate the drift numbers in the logs.
  it("counts each distinct word once", () => {
    const coverage = ladderCoverage("Miles currit. Miles clamat. Milites rident.", "beginner");
    assert.deepEqual(
      coverage.aboveLevel.map((w) => w.word),
      ["miles", "milites"],
    );
  });
});

describe("ladderCoverageLog", () => {
  // Checks that the log fields summarize unit, theme, student vocabulary, counts and word lists as flat strings, numbers, booleans or null.
  // The log goes to JSON lines and a database row, which need flat values to be searched.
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

  // Checks that a themed request with student vocabulary is logged with themed and studentVocabulary true, no unit, and no above-level words for the student's words.
  // Themed and custom requests may leave the ladder on purpose, and the log must mark them so they are not counted as drift.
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
