import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GENERATE_BEGINNER_PASSAGE_CONTEXT,
  GENERATE_ELEMENTARY_PASSAGE_CONTEXT,
  GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT,
  GENERATE_LEVEL_CONTEXT,
  GENERATE_RELATIVE_CLAUSE_CONTEXT,
  RELATIVE_CLAUSE_SINGLE_SHARE,
  pickRelativeClause,
  GENERATE_UPPER_PASSAGE_CONTEXT,
  GENERATE_SUBJECT_VARIETY_CONTEXT,
  GENERATE_THEME_CONTEXT,
  GENERATE_VARIETY_CONTEXT,
  buildGenerateContext,
  buildThemeGenerateContext,
  rectifyBilingualFields,
  unknownLatinTokens,
  validateGeneratedSentences,
} from "./generate-context.ts";
import { dictionaryDb } from "./dictionary/db.ts";
import type { Difficulty, Sentence } from "./magister.ts";
import { VOCABULARY_UNITS, unitsForLevel } from "./vocabulary-ladder.ts";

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

  it("names a random scene and its vocabulary unit when no theme is set", () => {
    const unit = unitsForLevel("intermediate")[0]!;
    const context = buildGenerateContext(
      { direction: "la-en", difficulty: "intermediate", count: 1 },
      { scene: { unit, scene: "a soldier (miles) at an army camp" } },
    );
    assert.ok(context.includes(GENERATE_VARIETY_CONTEXT));
    assert.ok(context.includes("Scene for this request: a soldier (miles) at an army camp."));
    assert.ok(context.includes(`Feature unit ${unit.number}, ${unit.title}`));
    assert.match(context, /take Latin words from units 1 to 18\./);
    assert.ok(!context.includes(GENERATE_THEME_CONTEXT));
    assert.doesNotMatch(context, /practice theme/i);
  });

  it("picks the scene from a unit at the requested level", () => {
    for (const difficulty of ["beginner", "elementary", "intermediate", "advanced"] as const) {
      const units = unitsForLevel(difficulty);
      for (let i = 0; i < 20; i += 1) {
        const context = buildGenerateContext({ direction: "en-la", difficulty, count: 1 });
        const number = Number(/Feature unit (\d+),/.exec(context)?.[1]);
        assert.ok(units.some((unit) => unit.number === number), `${difficulty}: unit ${number}`);
        const unit = VOCABULARY_UNITS[number - 1]!;
        const scene = /Scene for this request: (.*?)\. /.exec(context)?.[1] ?? "";
        assert.ok(unit.leads.some((lead) => scene.startsWith(`${lead} at `)), scene);
        assert.ok(unit.settings.some((setting) => scene.endsWith(` at ${setting}`)), scene);
      }
    }
  });

  it("lets a theme decide the vocabulary, with the ladder only as a preference", () => {
    const context = buildGenerateContext({ direction: "en-la", difficulty: "beginner", theme: "a day at the races" });
    assert.match(context, /the student's theme decides the words/);
    assert.match(context, /ladder word from units 1 to 6 .* prefer it/);
    assert.doesNotMatch(context, /Feature unit/);
    assert.doesNotMatch(context, /no content word from outside/);
  });

  it("lets the student's own vocabulary go beyond the ladder", () => {
    const context = buildGenerateContext({ direction: "en-la", difficulty: "beginner", vocabulary: "elephantus" });
    assert.match(context, /allowed even when they are not on the ladder/);
    assert.match(context, /build around these lemmas: elephantus/);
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

  it("lets beginner and elementary use relative clauses with qui", () => {
    assert.match(GENERATE_LEVEL_CONTEXT.beginner, /relative clause in the present with qui, quae, quod/);
    assert.match(GENERATE_LEVEL_CONTEXT.elementary, /Relative clauses with qui, quae, quod are allowed/);
    assert.doesNotMatch(GENERATE_LEVEL_CONTEXT.elementary, /postquam, qui\)/);
    for (const level of ["beginner", "elementary"] as const) {
      assert.match(GENERATE_LEVEL_CONTEXT[level], /No other subordinate clauses|no other subordinate clauses/, level);
    }
  });

  it("asks for a relative clause in every beginner and elementary passage", () => {
    for (const difficulty of ["beginner", "elementary"] as const) {
      const context = buildGenerateContext({ direction: "la-en", difficulty, count: 3 });
      assert.ok(context.includes(GENERATE_RELATIVE_CLAUSE_CONTEXT.passage), difficulty);
      assert.ok(!context.includes(GENERATE_RELATIVE_CLAUSE_CONTEXT.single), difficulty);
    }
  });

  it("asks for a relative clause in about a third of single beginner and elementary sentences", () => {
    const single = { direction: "en-la", difficulty: "beginner", count: 1 } as const;
    assert.equal(pickRelativeClause(single, () => 0), true);
    assert.equal(pickRelativeClause(single, () => RELATIVE_CLAUSE_SINGLE_SHARE), false);
    const withClause = buildGenerateContext(single, { relativeClause: true });
    assert.ok(withClause.includes(GENERATE_RELATIVE_CLAUSE_CONTEXT.single));
    const without = buildGenerateContext(single, { relativeClause: false });
    assert.ok(!without.includes(GENERATE_RELATIVE_CLAUSE_CONTEXT.single));
    assert.ok(!without.includes(GENERATE_RELATIVE_CLAUSE_CONTEXT.passage));
  });

  it("leaves relative clauses to the level rules above elementary and to the student's own grammar", () => {
    for (const difficulty of ["intermediate", "advanced"] as const) {
      assert.equal(pickRelativeClause({ direction: "la-en", difficulty, count: 3 }, () => 0), false);
    }
    const passage = { direction: "la-en", difficulty: "beginner", count: 3 } as const;
    assert.equal(pickRelativeClause({ ...passage, constructions: ["ablative absolute"] }, () => 0), false);
    assert.equal(pickRelativeClause({ ...passage, notes: "only the dative" }, () => 0), false);
    assert.equal(pickRelativeClause({ ...passage, theme: "chariot races" }, () => 0.99), true);
  });

  it("uses only dictionary-attested Latin in the relative clause examples", () => {
    for (const text of Object.values(GENERATE_RELATIVE_CLAUSE_CONTEXT)) {
      const example = /Example: (.*)$/.exec(text)![1]!;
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
