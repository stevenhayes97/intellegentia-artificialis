import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GENERATE_BEGINNER_PASSAGE_CONTEXT,
  GENERATE_ELEMENTARY_PASSAGE_CONTEXT,
  GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT,
  GENERATE_LEVEL_CONTEXT,
  GENERATE_UPPER_PASSAGE_CONTEXT,
  GENERATE_SUBJECT_VARIETY_CONTEXT,
  GENERATE_THEME_CONTEXT,
  GENERATE_VARIETY_CONTEXT,
  SCENE_LEADS,
  SCENE_SETTINGS,
  pickScene,
  buildGenerateContext,
  buildThemeGenerateContext,
  rectifyBilingualFields,
  unknownLatinTokens,
  validateGeneratedSentences,
} from "./generate-context.ts";
import { dictionaryDb } from "./dictionary/db.ts";
import type { Difficulty, Sentence } from "./magister.ts";

describe("buildThemeGenerateContext", () => {
  it("returns empty for blank theme", () => {
    assert.equal(buildThemeGenerateContext(""), "");
    assert.equal(buildThemeGenerateContext("   "), "");
  });

  it("embeds the theme and asks for engaging on-theme sentences", () => {
    const text = buildThemeGenerateContext("daily life in the forum");
    assert.match(text, /daily life in the forum/);
    assert.match(text, /engaging/i);
    assert.match(text, /Do not ignore the theme/);
  });

  it("escapes double quotes in the theme", () => {
    const text = buildThemeGenerateContext('life "in" Rome');
    assert.match(text, /life 'in' Rome/);
    assert.doesNotMatch(text, /life "in" Rome/);
  });
});

describe("buildGenerateContext", () => {
  it("asks to elaborate when a theme is set", () => {
    const context = buildGenerateContext({
      direction: "en-la",
      difficulty: "beginner",
      theme: "a merchant haggling in the forum",
    });
    assert.ok(context.includes(GENERATE_THEME_CONTEXT));
    assert.match(context, /a merchant haggling in the forum/);
    assert.match(context, /practice theme/i);
    assert.ok(!context.includes(GENERATE_VARIETY_CONTEXT));
  });

  it("names a random scene when no theme is set", () => {
    const context = buildGenerateContext(
      { direction: "la-en", difficulty: "intermediate", count: 1 },
      { scene: "a sailor (nauta) at a harbor" },
    );
    assert.ok(context.includes(GENERATE_VARIETY_CONTEXT));
    assert.ok(context.includes("Scene for this request: a sailor (nauta) at a harbor."));
    assert.ok(!context.includes(GENERATE_THEME_CONTEXT));
    assert.doesNotMatch(context, /practice theme/i);
  });

  it("picks scenes across the whole setting and lead lists", () => {
    assert.equal(pickScene(() => 0), `${SCENE_LEADS[0]} at ${SCENE_SETTINGS[0]}`);
    assert.equal(pickScene(() => 0.9999), `${SCENE_LEADS.at(-1)} at ${SCENE_SETTINGS.at(-1)}`);
    const seen = new Set(Array.from({ length: 200 }, () => pickScene()));
    assert.ok(seen.size > 100, `only ${seen.size} distinct scenes in 200 picks`);
  });

  it("offers a wide, duplicate-free scene list", () => {
    assert.ok(SCENE_SETTINGS.length >= 120, `${SCENE_SETTINGS.length} settings`);
    assert.ok(SCENE_LEADS.length >= 120, `${SCENE_LEADS.length} leads`);
    assert.equal(new Set(SCENE_SETTINGS).size, SCENE_SETTINGS.length);
    assert.equal(new Set(SCENE_LEADS).size, SCENE_LEADS.length);
  });

  it("names scene leads only with dictionary-attested Latin", () => {
    const latin = SCENE_LEADS.flatMap((lead) => {
      const match = lead.match(/\(([^)]*)\)/);
      return match && !/person/.test(match[1]) ? [match[1]] : [];
    });
    assert.ok(latin.length > 100);
    assert.deepEqual(unknownLatinTokens(latin.join(" ")), []);
  });

  it("asks beginner and elementary drafts to rotate subjects", () => {
    for (const difficulty of ["beginner", "elementary"] as const) {
      const context = buildGenerateContext({ direction: "en-la", difficulty, count: 3 });
      assert.ok(context.includes(GENERATE_SUBJECT_VARIETY_CONTEXT), difficulty);
    }
    for (const difficulty of ["intermediate", "advanced"] as const) {
      const context = buildGenerateContext({ direction: "en-la", difficulty, count: 3 });
      assert.ok(!context.includes(GENERATE_SUBJECT_VARIETY_CONTEXT), difficulty);
    }
  });

  it("asks beginner passages to keep one cast", () => {
    const passage = buildGenerateContext({ direction: "la-en", difficulty: "beginner", count: 3 });
    assert.ok(passage.includes(GENERATE_BEGINNER_PASSAGE_CONTEXT));
    const single = buildGenerateContext({ direction: "la-en", difficulty: "beginner", count: 1 });
    assert.ok(!single.includes(GENERATE_BEGINNER_PASSAGE_CONTEXT));
    for (const difficulty of ["elementary", "intermediate", "advanced"] as const) {
      const passage = buildGenerateContext({ direction: "la-en", difficulty, count: 3 });
      assert.ok(!passage.includes(GENERATE_BEGINNER_PASSAGE_CONTEXT), difficulty);
    }
  });

  it("gives each level its own passage template", () => {
    const passage = (difficulty: Difficulty) =>
      buildGenerateContext({ direction: "la-en", difficulty, count: 3 });
    assert.ok(passage("beginner").includes(GENERATE_BEGINNER_PASSAGE_CONTEXT));
    assert.ok(!passage("beginner").includes(GENERATE_ELEMENTARY_PASSAGE_CONTEXT));
    assert.ok(passage("elementary").includes(GENERATE_ELEMENTARY_PASSAGE_CONTEXT));
    assert.ok(!passage("elementary").includes(GENERATE_BEGINNER_PASSAGE_CONTEXT));
    for (const difficulty of ["intermediate", "advanced"] as const) {
      assert.ok(passage(difficulty).includes(GENERATE_UPPER_PASSAGE_CONTEXT), difficulty);
      assert.ok(!passage(difficulty).includes(GENERATE_ELEMENTARY_PASSAGE_CONTEXT), difficulty);
    }
    const single = buildGenerateContext({ direction: "la-en", difficulty: "advanced", count: 1 });
    assert.ok(!single.includes(GENERATE_UPPER_PASSAGE_CONTEXT));
  });

  it("sends only the requested level's spec", () => {
    const levels = ["beginner", "elementary", "intermediate", "advanced"] as const;
    for (const difficulty of levels) {
      const context = buildGenerateContext({ direction: "en-la", difficulty, count: 1 });
      for (const other of levels) {
        assert.equal(context.includes(GENERATE_LEVEL_CONTEXT[other]), other === difficulty, `${difficulty}/${other}`);
      }
    }
  });

  it("uses only dictionary-attested Latin in the beginner passage examples", () => {
    const latin = GENERATE_BEGINNER_PASSAGE_CONTEXT.match(/\(([^)]*)\)/g)!.join(" ");
    assert.deepEqual(unknownLatinTokens(latin), []);
  });

  it("uses only dictionary-attested Latin in the level and passage examples", () => {
    const texts = [...Object.values(GENERATE_LEVEL_CONTEXT), GENERATE_ELEMENTARY_PASSAGE_CONTEXT];
    for (const text of texts) {
      const example = /Example: (.*)$/.exec(text)?.[1];
      if (!example) continue;
      assert.deepEqual(unknownLatinTokens(example), [], example);
    }
  });

  it("suggests only dictionary-attested subject forms", () => {
    const lemmas = GENERATE_SUBJECT_VARIETY_CONTEXT.match(/\(([^)]*)\)/g)!.join(" ");
    assert.deepEqual(unknownLatinTokens(lemmas), []);
  });

  it("asks to mark invariant English nouns for English→Latin", () => {
    const context = buildGenerateContext({ direction: "en-la", difficulty: "beginner", count: 1 });
    assert.ok(context.includes(GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT));
  });

  it("does not ask for invariant English noun markers for Latin→English", () => {
    const context = buildGenerateContext({ direction: "la-en", difficulty: "beginner", count: 1 });
    assert.ok(!context.includes(GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT));
  });
});

describe("unknownLatinTokens", () => {
  it("accepts attested inflected forms", () => {
    assert.deepEqual(unknownLatinTokens("Puella in forum ambulat."), []);
    assert.deepEqual(unknownLatinTokens("In horto canto."), []);
  });

  it("accepts ordinary textbook sentences", () => {
    const sentences = [
      "Puella est in horto.",
      "Agricolae in agris laborant et servi aquam portant.",
      "Milites urbem magnam oppugnaverunt.",
      "Mater filiae pulchram rosam dedit.",
      "Nomen mihi est Marcus.",
      "Rex, qui hostes vicerat, Romam rediit.",
      "Caesar dixit se cum exercitu venturum esse.",
      "Pueri, cum magistrum vidissent, tacuerunt.",
      "Hannibal elephantos trans Alpes duxit ut Romanos terreret.",
      "Senatus populusque Romanus pacem petivit.",
    ];
    for (const sentence of sentences) {
      assert.deepEqual(unknownLatinTokens(sentence), [], sentence);
    }
  });

  it("accepts the app's own example sentences", () => {
    const rows = dictionaryDb.prepare("SELECT latin FROM curated_sentences").all() as Array<{ latin: string }>;
    const flagged = rows.filter((row) => unknownLatinTokens(row.latin).length > 0);
    assert.ok(rows.length > 1000);
    // A handful use Greek endings or spellings the dictionary lacks (Cybelen, geneseos).
    assert.ok(
      flagged.length <= rows.length / 200,
      `${flagged.length} of ${rows.length} flagged, e.g. ${flagged.slice(0, 5).map((row) => row.latin).join(" | ")}`,
    );
  });

  it("flags invented or malformed forms", () => {
    assert.deepEqual(unknownLatinTokens("Puellax foro ambulat."), ["puellax"]);
    assert.deepEqual(unknownLatinTokens("Puella in forums ambulat."), ["forums"]);
  });

  it("accepts enclitic -que on a declined noun", () => {
    assert.deepEqual(unknownLatinTokens("Puer puellaque in horto ambulant."), []);
  });

  it("accepts enclitic -ne on a verb form", () => {
    assert.deepEqual(unknownLatinTokens("Ambulatne puella in forum?"), []);
  });

  it("accepts enclitic -que after a form ending in -uis", () => {
    assert.deepEqual(unknownLatinTokens("Cum amicis suisque venit."), []);
  });

  it("flags every English word of an English sentence that is not also Latin", () => {
    assert.deepEqual(unknownLatinTokens("The girl walks."), ["the", "girl", "walks"]);
  });
});

describe("rectifyBilingualFields", () => {
  it("swaps when Latin→English fields are reversed", () => {
    const fixed = rectifyBilingualFields(
      "The girl walks in the garden.",
      "Puella in horto ambulat.",
      "la",
    );
    assert.equal(fixed.sourceText, "Puella in horto ambulat.");
    assert.equal(fixed.referenceTranslation, "The girl walks in the garden.");
  });

  it("swaps when English→Latin fields are reversed", () => {
    const fixed = rectifyBilingualFields(
      "Puella in horto ambulat.",
      "The girl walks in the garden.",
      "en",
    );
    assert.equal(fixed.sourceText, "The girl walks in the garden.");
    assert.equal(fixed.referenceTranslation, "Puella in horto ambulat.");
  });

  it("leaves correct Latin→English fields alone", () => {
    const sourceText = "Puella in horto ambulat.";
    const referenceTranslation = "The girl walks in the garden.";
    const fixed = rectifyBilingualFields(sourceText, referenceTranslation, "la");
    assert.equal(fixed.sourceText, sourceText);
    assert.equal(fixed.referenceTranslation, referenceTranslation);
  });
});

describe("validateGeneratedSentences", () => {
  const base: Omit<Sentence, "sourceText" | "referenceTranslation" | "sourceLanguage" | "targetLanguage"> = {
    id: "sent_test",
    difficulty: "beginner",
    hints: [],
  };

  it("checks Latin source sentences", () => {
    const issues = validateGeneratedSentences([
      {
        ...base,
        sourceLanguage: "la",
        targetLanguage: "en",
        sourceText: "Puellax ambulat.",
        referenceTranslation: "The girl walks.",
      },
    ]);
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.field, "sourceText");
    assert.deepEqual(issues[0]?.unknownTokens, ["puellax"]);
  });

  it("checks Latin reference translations for English prompts", () => {
    const issues = validateGeneratedSentences([
      {
        ...base,
        sourceLanguage: "en",
        targetLanguage: "la",
        sourceText: "The girl walks.",
        referenceTranslation: "Puella in forums ambulat.",
      },
    ]);
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.field, "referenceTranslation");
    assert.deepEqual(issues[0]?.unknownTokens, ["forums"]);
  });
});
