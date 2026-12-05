import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GLOSS_TIER_BOUNDARY_LOWER,
  GLOSS_TIER_EXACT,
  GLOSS_TIER_LEADING,
  GLOSS_TIER_SUBSTRING,
  englishQueryVariants,
  isEnglishStopword,
  scoreEnglishDefinition,
  searchEnglishGlosses,
} from "./dictionary/english-gloss.ts";

describe("englishQueryVariants", () => {
  it("stems common learner inflections", () => {
    assert.ok(englishQueryVariants("walks").includes("walk"));
    assert.ok(englishQueryVariants("picks").includes("pick"));
    assert.ok(englishQueryVariants("gardens").includes("garden"));
  });

  it("drops a letter only from a doubled final consonant", () => {
    assert.ok(englishQueryVariants("running").includes("run"));
    assert.ok(englishQueryVariants("stopped").includes("stop"));
    assert.ok(englishQueryVariants("singing").includes("sing"));
    assert.ok(!englishQueryVariants("singing").includes("sin"));
    assert.ok(englishQueryVariants("walked").includes("walk"));
    assert.ok(!englishQueryVariants("walked").includes("wal"));
  });
});

describe("isEnglishStopword", () => {
  it("flags function words", () => {
    assert.equal(isEnglishStopword("the"), true);
    assert.equal(isEnglishStopword("in"), true);
    assert.equal(isEnglishStopword("girl"), false);
  });
});

describe("scoreEnglishDefinition", () => {
  it("prefers exact rank-1 gloss over a lower-ranked mention", () => {
    const exact = scoreEnglishDefinition("walk", ["walk"], 1, "walk");
    const lower = scoreEnglishDefinition("walk", ["walk"], 3, "the worst rogue that walks on two legs");
    assert.ok(exact);
    assert.ok(lower);
    assert.equal(exact.tier, GLOSS_TIER_EXACT);
    assert.ok(lower.tier > exact.tier);
  });

  it("treats a leading sense before a comma as tier leading", () => {
    const score = scoreEnglishDefinition("walk", ["walk"], 1, "walk, to travel");
    assert.ok(score);
    assert.equal(score.tier, GLOSS_TIER_LEADING);
  });

  it("falls back to substring only when no boundary match exists", () => {
    const score = scoreEnglishDefinition("zzz", ["zzz"], 2, "something zzzish");
    assert.ok(score);
    assert.equal(score.tier, GLOSS_TIER_SUBSTRING);
  });
});

describe("searchEnglishGlosses", () => {
  it("returns stopword results without matches", () => {
    const result = searchEnglishGlosses("the");
    assert.equal(result.stopword, true);
    assert.deepEqual(result.matches, []);
  });

  it("orders girl ahead of long diminutives", () => {
    const keys = searchEnglishGlosses("girl").matches.map((match) => match.key);
    const puella = keys.indexOf("puella");
    const adulescentula = keys.indexOf("adulescentula");
    assert.ok(puella >= 0);
    assert.ok(adulescentula >= 0);
    assert.ok(puella < adulescentula);
  });

  it("includes gender on noun matches", () => {
    const puella = searchEnglishGlosses("girl").matches.find((match) => match.key === "puella");
    assert.ok(puella);
    assert.equal(puella.gender, "F");
  });

  it("finds walk verbs from walks", () => {
    const keys = searchEnglishGlosses("walks").matches.map((match) => match.key);
    assert.ok(keys.includes("ambulo"));
    assert.ok(keys.includes("gradior"));
  });

  it("boosts lemmas present in Latin context", () => {
    const plain = searchEnglishGlosses("girl").matches.map((match) => match.key);
    const withContext = searchEnglishGlosses("girl", {
      contextLatin: "Puella rosam in horto legit.",
    }).matches.map((match) => match.key);
    assert.equal(withContext[0], "puella");
    assert.ok(plain.indexOf("puella") >= 0);
  });

  it("finds eat verbs ahead of substring noise", () => {
    const keys = searchEnglishGlosses("eat").matches.map((match) => match.key);
    assert.ok(keys.includes("edo1"));
    assert.ok(keys.includes("vescor"));
    assert.ok(keys.indexOf("edo1") < keys.indexOf("ambedo"));
    assert.equal(searchEnglishGlosses("eat").bestTier, GLOSS_TIER_EXACT);
  });
});
describe("preposition filter on function words labelled adv.prep.", () => {
  it("finds supra and super for above/over when filtering to prepositions", () => {
    for (const query of ["above", "over"]) {
      const keys = searchEnglishGlosses(query, { partsOfSpeech: new Set(["preposition"]) }).matches.map((m) => m.key);
      assert.ok(keys.includes("supra"), `${query}: supra`);
      assert.ok(keys.includes("super2"), `${query}: super2`);
    }
  });
});
