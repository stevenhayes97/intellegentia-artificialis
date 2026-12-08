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
  it("has six units per level, in level order", () => {
    for (const level of LADDER_LEVELS) {
      assert.equal(unitsForLevel(level).length, 6, level);
    }
    const order = VOCABULARY_UNITS.map((unit) => LADDER_LEVELS.indexOf(unit.level));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.deepEqual(
      VOCABULARY_UNITS.map((unit) => unit.number),
      VOCABULARY_UNITS.map((_, index) => index + 1),
    );
  });

  it("makes each level's ceiling the last unit of that level", () => {
    assert.deepEqual(LADDER_LEVELS.map(lastUnitNumber), [6, 12, 18, 24]);
  });

  it("introduces each word once, so later units only add to earlier ones", () => {
    const words = VOCABULARY_UNITS.flatMap((unit) => unit.words);
    const repeated = words.filter((word, index) => words.indexOf(word) !== index);
    assert.deepEqual(repeated, []);
    assert.ok(words.length >= 600, `${words.length} words`);
  });

  it("gives every unit a real word list, settings, and leads", () => {
    for (const unit of VOCABULARY_UNITS) {
      assert.ok(unit.words.length >= 15, `${unit.title}: ${unit.words.length} words`);
      assert.ok(unit.settings.length >= 2, `${unit.title}: settings`);
      assert.ok(unit.leads.length >= 3, `${unit.title}: leads`);
      assert.ok(unit.topic.length > 0 && unit.title.length > 0);
    }
  });

  it("lists only Lewis & Short headwords", () => {
    for (const unit of VOCABULARY_UNITS) {
      assert.deepEqual(unknownLatinTokens(unit.words.join(" ")), [], unit.title);
    }
  });

  it("names scene leads only with dictionary-attested Latin", () => {
    const latin = VOCABULARY_UNITS.flatMap((unit) => unit.leads).flatMap((lead) => {
      const match = lead.match(/\(([^)]*)\)/);
      return match && !/person/.test(match[1]!) ? [match[1]!] : [];
    });
    assert.ok(latin.length > 100);
    assert.deepEqual(unknownLatinTokens(latin.join(" ")), []);
  });

  it("offers a wide, duplicate-free scene list", () => {
    const settings = VOCABULARY_UNITS.flatMap((unit) => unit.settings);
    const leads = VOCABULARY_UNITS.flatMap((unit) => unit.leads);
    assert.ok(settings.length >= 120, `${settings.length} settings`);
    assert.ok(leads.length >= 120, `${leads.length} leads`);
    assert.equal(new Set(settings).size, settings.length);
    assert.equal(new Set(leads).size, leads.length);
  });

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

  it("still varies scenes within a level", () => {
    const seen = new Set(Array.from({ length: 200 }, () => pickLadderScene("beginner").scene));
    assert.ok(seen.size > 60, `only ${seen.size} distinct beginner scenes in 200 picks`);
  });

  it("states the ceiling and the off-ladder rule for the level", () => {
    for (const level of LADDER_LEVELS) {
      const unit = unitsForLevel(level)[2]!;
      const context = buildVocabularyContext(level, { unit });
      assert.match(context, new RegExp(`units 1 to ${lastUnitNumber(level)}\\.`));
      assert.ok(context.includes(`Feature unit ${unit.number}, ${unit.title} (${unit.topic})`));
      assert.ok(context.includes(OFF_LADDER_RULE[level]));
    }
  });

  it("keeps beginner vocabulary strictly on the ladder", () => {
    assert.match(OFF_LADDER_RULE.beginner, /no content word from outside/);
  });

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
