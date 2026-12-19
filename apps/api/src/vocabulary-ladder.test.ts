import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unknownLatinTokens } from "./generate-context.ts";
import {
  LADDER_LEVELS,
  OFF_LADDER_RULE,
  VOCABULARY_UNITS,
  buildVocabularyContext,
  lastUnitNumber,
  pickLadderScene,
  unitsForLevel,
} from "./vocabulary-ladder.ts";

describe("vocabulary ladder", () => {
  // Checks that every level has its units (six, but three each for intermediate and advanced, which split the old intermediate's six), that units are ordered by level, and that unit numbers run 1, 2, 3 without gaps.
  // Level ceilings and log labels depend on that numbering, and a level with no units would fall back to random words from the whole ladder.
  it("gives every level its units, in level order", () => {
    assert.deepEqual(
      LADDER_LEVELS.map((level) => unitsForLevel(level).length),
      [6, 6, 3, 3, 6],
    );
    const order = VOCABULARY_UNITS.map((unit) => LADDER_LEVELS.indexOf(unit.level));
    assert.deepEqual(
      order,
      [...order].sort((a, b) => a - b),
    );
    assert.deepEqual(
      VOCABULARY_UNITS.map((unit) => unit.number),
      VOCABULARY_UNITS.map((_, index) => index + 1),
    );
  });

  // Checks that each level's vocabulary ceiling is its last unit (6, 12, 15, 18, 24).
  // A request may use words up to its ceiling, so a wrong ceiling would let words in too early or block words the student has learned.
  it("makes each level's ceiling the last unit of that level", () => {
    assert.deepEqual(LADDER_LEVELS.map(lastUnitNumber), [6, 12, 15, 18, 24]);
  });

  // Checks that no word appears in more than one unit and that the ladder has at least 600 words.
  // Each word must have one unit where it is introduced, or level checks would give conflicting answers, and the size guards against lost words.
  it("introduces each word once, so later units only add to earlier ones", () => {
    const words = VOCABULARY_UNITS.flatMap((unit) => unit.words);
    const repeated = words.filter((word, index) => words.indexOf(word) !== index);
    assert.deepEqual(repeated, []);
    assert.ok(words.length >= 600, `${words.length} words`);
  });

  // Checks that every unit has at least 15 words, 2 settings, 3 scene leads, a topic and a title.
  // Thin units give the model too little to write varied passages from.
  it("gives every unit a real word list, settings, and leads", () => {
    for (const unit of VOCABULARY_UNITS) {
      assert.ok(unit.words.length >= 15, `${unit.title}: ${unit.words.length} words`);
      assert.ok(unit.settings.length >= 2, `${unit.title}: settings`);
      assert.ok(unit.leads.length >= 3, `${unit.title}: leads`);
      assert.ok(unit.topic.length > 0 && unit.title.length > 0);
    }
  });

  // Checks that every word on the ladder is a Lewis & Short headword.
  // Generated Latin must use dictionary words, and the ladder would steer the model towards words that fail the dictionary check.
  it("lists only Lewis & Short headwords", () => {
    for (const unit of VOCABULARY_UNITS) {
      assert.deepEqual(unknownLatinTokens(unit.words.join(" ")), [], unit.title);
    }
  });

  // Checks that the Latin named in brackets in scene leads (more than 100 words) is all found in the dictionary.
  // The leads seed the model's scenes, so any made-up Latin in them would end up in generated passages.
  it("names scene leads only with dictionary-attested Latin", () => {
    const latin = VOCABULARY_UNITS.flatMap((unit) => unit.leads).flatMap((lead) => {
      const match = lead.match(/\(([^)]*)\)/);
      return match && !/person/.test(match[1]!) ? [match[1]!] : [];
    });
    assert.ok(latin.length > 100);
    assert.deepEqual(unknownLatinTokens(latin.join(" ")), []);
  });

  // Checks that there are at least 120 settings and 120 leads in total, with no duplicates.
  // A wide pool keeps passages from repeating the same scenes, which was the original complaint.
  it("offers a wide, duplicate-free scene list", () => {
    const settings = VOCABULARY_UNITS.flatMap((unit) => unit.settings);
    const leads = VOCABULARY_UNITS.flatMap((unit) => unit.leads);
    assert.ok(settings.length >= 120, `${settings.length} settings`);
    assert.ok(leads.length >= 120, `${leads.length} leads`);
    assert.equal(new Set(settings).size, settings.length);
    assert.equal(new Set(leads).size, leads.length);
  });

  // Checks that scene picks always come from units of the requested level, from the first to the last unit, built as lead at setting.
  // Scenes used to be picked from one flat list whatever the level, which gave beginners scenes meant for advanced students.
  it("picks scenes only from units at the requested level", () => {
    for (const level of LADDER_LEVELS) {
      const first = pickLadderScene(level, () => 0);
      const last = pickLadderScene(level, () => 0.9999);
      assert.equal(first.unit, unitsForLevel(level)[0]);
      assert.equal(last.unit, unitsForLevel(level).at(-1));
      assert.equal(first.scene, `${first.unit.leads[0]} at ${first.unit.settings[0]}`);
      assert.equal(last.scene, `${last.unit.leads.at(-1)} at ${last.unit.settings.at(-1)}`);
    }
  });

  // Checks that 200 beginner picks give more than 60 different scenes.
  // Restricting scenes to a level must not make them repetitive.
  it("still varies scenes within a level", () => {
    const seen = new Set(Array.from({ length: 200 }, () => pickLadderScene("beginner").scene));
    assert.ok(seen.size > 60, `only ${seen.size} distinct beginner scenes in 200 picks`);
  });

  // Checks that the per-request context states the level's unit range, the featured unit with its title and topic, and the level's rule for words off the ladder.
  // This small context is all the model gets per request about the ladder, so it must say exactly which words are allowed.
  it("states the ceiling and the off-ladder rule for the level", () => {
    for (const level of LADDER_LEVELS) {
      const unit = unitsForLevel(level)[2]!;
      const context = buildVocabularyContext(level, { unit });
      assert.match(context, new RegExp(`units 1 to ${lastUnitNumber(level)}\\.`));
      assert.ok(context.includes(`Feature unit ${unit.number}, ${unit.title} (${unit.topic})`));
      assert.ok(context.includes(OFF_LADDER_RULE[level]));
    }
  });

  // Checks that the beginner off-ladder rule says no content word may come from outside the ladder.
  // Beginners are the most likely to be lost by an unknown word, so their rule is the strictest.
  it("keeps beginner vocabulary strictly on the ladder", () => {
    assert.match(OFF_LADDER_RULE.beginner, /no content word from outside/);
  });

  // Checks that the cached system prompt contains the Vocabulary ladder section with every unit's word list, and no leftover placeholder comment.
  // The word lists live in the cached prompt to keep per-request cost low, and a missed npm run tutor:sync would leave the model without them.
  it("writes the ladder into the cached system prompt", async () => {
    const { magisterSystemPrompt } = await import("./magister-model.ts");
    const system = magisterSystemPrompt();
    assert.match(system, /### Vocabulary ladder/);
    assert.doesNotMatch(system, /<!-- vocabulary-ladder -->/);
    for (const unit of VOCABULARY_UNITS) {
      assert.ok(
        system.includes(`${unit.number}. *${unit.title}* (${unit.topic}): ${unit.words.join(", ")}`),
        unit.title,
      );
    }
  });
});
