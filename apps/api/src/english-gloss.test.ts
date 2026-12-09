import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import {
  GLOSS_TIER_BOUNDARY_LOWER,
  GLOSS_TIER_EXACT,
  GLOSS_TIER_LEADING,
  GLOSS_TIER_SUBSTRING,
  ENGLISH_FUNCTION_WORDS,
  englishFunctionWordKeys,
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
  it("flags only English words with no Latin counterpart", () => {
    assert.equal(isEnglishStopword("the"), true);
    assert.equal(isEnglishStopword("of"), true);
    assert.equal(isEnglishStopword("in"), false);
    assert.equal(isEnglishStopword("that"), false);
    assert.equal(isEnglishStopword("girl"), false);
  });
});

/** The words the old flat stopword list refused to search. */
const FORMER_STOPWORDS = [
  "a", "an", "and", "as", "at", "be", "but", "by", "for", "from", "he", "her", "him", "his", "i", "if",
  "in", "into", "is", "it", "its", "me", "my", "no", "not", "of", "on", "or", "she", "so", "than", "that",
  "the", "their", "them", "then", "there", "they", "this", "to", "too", "us", "was", "we", "were", "what",
  "when", "who", "with", "you", "your",
];

describe("english-function-words.json", () => {
  const glossed = dictionaryDb.prepare(
    "SELECT COUNT(*) AS n FROM curated_definitions WHERE entry_key = ?",
  );

  it("covers every word of the old stopword list", () => {
    for (const word of FORMER_STOPWORDS) assert.ok(ENGLISH_FUNCTION_WORDS.has(word), word);
  });

  it("lists only lowercase single words, each Latin entry once", () => {
    for (const [word, keys] of ENGLISH_FUNCTION_WORDS) {
      assert.match(word, /^[a-z]+$/, word);
      assert.equal(new Set(keys).size, keys.length, `duplicate entry for ${word}`);
    }
  });

  it("names only dictionary entries with curated glosses", () => {
    for (const [word, keys] of ENGLISH_FUNCTION_WORDS) {
      for (const key of keys) {
        const row = glossed.get(key) as { n: number };
        assert.ok(row.n > 0, `${word} → ${key} has no curated definitions`);
      }
    }
  });

  it("maps that to the demonstratives, the relative and the conjunctions", () => {
    assert.deepEqual(englishFunctionWordKeys("That"), ["ille", "is", "iste", "qui1", "ut", "quod1"]);
    assert.equal(englishFunctionWordKeys("that one"), null);
    assert.equal(englishFunctionWordKeys("girl"), null);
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

  it("finds ille and qui for that", () => {
    const result = searchEnglishGlosses("that");
    assert.equal(result.stopword, false);
    assert.equal(result.bestTier, GLOSS_TIER_EXACT);
    assert.deepEqual(
      result.matches.map((match) => match.key),
      ["ille", "is", "iste", "qui1", "ut", "quod1"],
    );
  });

  it("puts the function word the Latin context uses first", () => {
    const relative = searchEnglishGlosses("that", { contextLatin: "Puella quae cantat laeta est." });
    assert.equal(relative.matches[0]?.key, "qui1");
    const demonstrative = searchEnglishGlosses("that", { contextLatin: "Istud templum magnum est." });
    assert.equal(demonstrative.matches[0]?.key, "iste");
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
