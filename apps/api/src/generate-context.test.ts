import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GENERATE_BEGINNER_PASSAGE_CONTEXT,
  GENERATE_ELEMENTARY_PASSAGE_CONTEXT,
  GENERATE_NEW_AND_REVIEW_CONTEXT,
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
  // Checks that a blank or whitespace-only theme gives no theme context.
  // An empty theme must not tell the model to follow a theme that does not exist.
  it("returns empty for blank theme", () => {
    assert.equal(buildThemeGenerateContext(""), "");
    assert.equal(buildThemeGenerateContext("   "), "");
  });

  // Checks that the theme context includes the theme and asks for engaging sentences that do not ignore it.
  // The model used to drift away from the theme, so the instruction has to be explicit.
  it("embeds the theme and asks for engaging on-theme sentences", () => {
    const text = buildThemeGenerateContext("daily life in the forum");
    assert.match(text, /daily life in the forum/);
    assert.match(text, /engaging/i);
    assert.match(text, /Do not ignore the theme/);
  });

  // Checks that double quotes in a theme are turned into single quotes in the context.
  // The theme is placed inside quotes in the instruction, and a stray quote could break out of it.
  it("escapes double quotes in the theme", () => {
    const text = buildThemeGenerateContext('life "in" Rome');
    assert.match(text, /life 'in' Rome/);
    assert.doesNotMatch(text, /life "in" Rome/);
  });
});

describe("buildGenerateContext", () => {
  // Checks that with a theme set, the context includes the theme rules and the theme, and leaves out the random-scene variety text.
  // A theme replaces the random scene, and sending both would give the model mixed signals.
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

  // Checks that without a theme, the context names a scene, its featured unit, and the level's word range, with no theme text.
  // The scene and unit give variety and keep vocabulary at the right level when the student set no theme.
  it("names a random scene and its vocabulary unit when no theme is set", () => {
    const unit = unitsForLevel("intermediate")[0]!;
    const context = buildGenerateContext(
      { direction: "la-en", difficulty: "intermediate", count: 1 },
      { scene: { unit, scene: "a soldier (miles) at an army camp" } },
    );
    assert.ok(context.includes(GENERATE_VARIETY_CONTEXT));
    assert.ok(context.includes("Scene for this request: a soldier (miles) at an army camp."));
    assert.ok(context.includes(`Feature unit ${unit.number}, ${unit.title}`));
    assert.match(context, /take Latin words from units 1 to 15\./);
    assert.ok(!context.includes(GENERATE_THEME_CONTEXT));
    assert.doesNotMatch(context, /practice theme/i);
  });

  // Checks over many requests at each level that the featured unit belongs to that level and the scene is built from that unit's leads and settings.
  // Scenes used to be picked from one list whatever the level, which gave beginners advanced scenes.
  it("picks the scene from a unit at the requested level", () => {
    for (const difficulty of ["beginner", "elementary", "intermediate", "upper-intermediate", "advanced"] as const) {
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

  // Checks that with a theme, the context lets the theme decide the words, only prefers ladder words, and has no featured unit or strict beginner rule.
  // Student choices override the ladder by design, so the strict rule must not block on-theme words.
  it("lets a theme decide the vocabulary, with the ladder only as a preference", () => {
    const context = buildGenerateContext({ direction: "en-la", difficulty: "beginner", theme: "a day at the races" });
    assert.match(context, /the student's theme decides the words/);
    assert.match(context, /ladder word from units 1 to 6 .* prefer it/);
    assert.doesNotMatch(context, /Feature unit/);
    assert.doesNotMatch(context, /no content word from outside/);
  });

  // Checks that the student's own vocabulary is allowed even off the ladder and that the context asks the model to build around those lemmas.
  // Words the student asked for must appear, even if they would be above the level.
  it("lets the student's own vocabulary go beyond the ladder", () => {
    const context = buildGenerateContext({ direction: "en-la", difficulty: "beginner", vocabulary: "elephantus" });
    assert.match(context, /allowed even when they are not on the ladder/);
    assert.match(context, /build around these lemmas: elephantus/);
  });

  // Checks that beginner and elementary passages are told to rotate subjects, and intermediate and advanced are not.
  // Simple passages tend to start every sentence with the same subject, which reads badly and teaches less.
  it("asks beginner and elementary drafts to rotate subjects", () => {
    for (const difficulty of ["beginner", "elementary"] as const) {
      const context = buildGenerateContext({ direction: "en-la", difficulty, count: 3 });
      assert.ok(context.includes(GENERATE_SUBJECT_VARIETY_CONTEXT), difficulty);
    }
    for (const difficulty of ["intermediate", "upper-intermediate", "advanced"] as const) {
      const context = buildGenerateContext({ direction: "en-la", difficulty, count: 3 });
      assert.ok(!context.includes(GENERATE_SUBJECT_VARIETY_CONTEXT), difficulty);
    }
  });

  // Checks that only beginner passages of more than one sentence are told to keep one cast of characters.
  // Beginners follow a passage more easily when the same people appear, and the instruction is meaningless for one sentence.
  it("asks beginner passages to keep one cast", () => {
    const passage = buildGenerateContext({ direction: "la-en", difficulty: "beginner", count: 3 });
    assert.ok(passage.includes(GENERATE_BEGINNER_PASSAGE_CONTEXT));
    const single = buildGenerateContext({ direction: "la-en", difficulty: "beginner", count: 1 });
    assert.ok(!single.includes(GENERATE_BEGINNER_PASSAGE_CONTEXT));
    for (const difficulty of ["elementary", "intermediate", "upper-intermediate", "advanced"] as const) {
      const passage = buildGenerateContext({ direction: "la-en", difficulty, count: 3 });
      assert.ok(!passage.includes(GENERATE_BEGINNER_PASSAGE_CONTEXT), difficulty);
    }
  });

  // Checks that each level gets its own passage template (beginner, elementary, or upper) and a single sentence gets none.
  // Passage complexity should rise with the level, and mixing templates would confuse the model.
  it("gives each level its own passage template", () => {
    const passage = (difficulty: Difficulty) =>
      buildGenerateContext({ direction: "la-en", difficulty, count: 3 });
    assert.ok(passage("beginner").includes(GENERATE_BEGINNER_PASSAGE_CONTEXT));
    assert.ok(!passage("beginner").includes(GENERATE_ELEMENTARY_PASSAGE_CONTEXT));
    assert.ok(passage("elementary").includes(GENERATE_ELEMENTARY_PASSAGE_CONTEXT));
    assert.ok(!passage("elementary").includes(GENERATE_BEGINNER_PASSAGE_CONTEXT));
    for (const difficulty of ["intermediate", "upper-intermediate", "advanced"] as const) {
      assert.ok(passage(difficulty).includes(GENERATE_UPPER_PASSAGE_CONTEXT), difficulty);
      assert.ok(!passage(difficulty).includes(GENERATE_ELEMENTARY_PASSAGE_CONTEXT), difficulty);
    }
    const single = buildGenerateContext({ direction: "la-en", difficulty: "advanced", count: 1 });
    assert.ok(!single.includes(GENERATE_UPPER_PASSAGE_CONTEXT));
  });

  // Checks that the context includes only the requested level's grammar spec.
  // Sending every level's spec would cost more and could make the model use grammar from the wrong level.
  it("sends only the requested level's spec", () => {
    const levels = ["beginner", "elementary", "intermediate", "upper-intermediate", "advanced"] as const;
    for (const difficulty of levels) {
      const context = buildGenerateContext({ direction: "en-la", difficulty, count: 1 });
      for (const other of levels) {
        assert.equal(context.includes(GENERATE_LEVEL_CONTEXT[other]), other === difficulty, `${difficulty}/${other}`);
      }
    }
  });

  // Checks that the Latin examples in the beginner passage template are all dictionary words.
  // The model copies from examples, so they must pass the same dictionary check as its output.
  it("uses only dictionary-attested Latin in the beginner passage examples", () => {
    const latin = GENERATE_BEGINNER_PASSAGE_CONTEXT.match(/\(([^)]*)\)/g)!.join(" ");
    assert.deepEqual(unknownLatinTokens(latin), []);
  });

  // Checks that the Latin examples in every level spec and the elementary passage template are dictionary words.
  // Bad examples in the prompt would lead the model to produce Latin that fails validation.
  it("uses only dictionary-attested Latin in the level and passage examples", () => {
    const texts = [...Object.values(GENERATE_LEVEL_CONTEXT), GENERATE_ELEMENTARY_PASSAGE_CONTEXT];
    for (const text of texts) {
      const example = /Example: (.*)$/.exec(text)?.[1];
      if (!example) continue;
      assert.deepEqual(unknownLatinTokens(example), [], example);
    }
  });

  // Checks that each level above beginner builds on the one below and names what it does not use yet.
  // The levels are meant to stack, so a step up adds a small chunk of grammar instead of a new set of rules.
  it("builds each level on the one below", () => {
    assert.match(GENERATE_LEVEL_CONTEXT.elementary, /Everything from beginner, plus/);
    assert.match(GENERATE_LEVEL_CONTEXT.intermediate, /Everything from elementary, plus/);
    assert.match(GENERATE_LEVEL_CONTEXT["upper-intermediate"], /Everything from intermediate, plus/);
    assert.match(GENERATE_LEVEL_CONTEXT.advanced, /Everything from upper intermediate, plus/);
    for (const level of ["elementary", "intermediate", "upper-intermediate"] as const) {
      assert.match(GENERATE_LEVEL_CONTEXT[level], /Not yet:/, level);
    }
  });

  // Checks where each tense and the first subjunctive come in: imperfect and perfect at elementary, future and pluperfect at intermediate, cum and purpose clauses at upper intermediate.
  // Elementary used to add the imperfect, future, dative, and relatives in every case at once, which was too big a jump from the present-only beginner level.
  it("spreads the tenses and the subjunctive across the levels", () => {
    assert.match(GENERATE_LEVEL_CONTEXT.elementary, /imperfect and perfect indicative/);
    assert.match(GENERATE_LEVEL_CONTEXT.elementary, /no future, no dative/);
    assert.match(GENERATE_ELEMENTARY_PASSAGE_CONTEXT, /No future tense/);
    assert.doesNotMatch(GENERATE_ELEMENTARY_PASSAGE_CONTEXT, /\bcras\b|ibunt/);
    assert.match(GENERATE_LEVEL_CONTEXT.intermediate, /future and pluperfect/);
    assert.match(GENERATE_LEVEL_CONTEXT.intermediate, /no subjunctive/);
    assert.match(GENERATE_LEVEL_CONTEXT["upper-intermediate"], /cum with the subjunctive, and purpose clauses/);
  });

  // Checks that every level above beginner gets the new-grammar-and-review rule, and beginner does not.
  // Putting the new grammar in every sentence turned passages into one repeated pattern, so only about half carry it.
  it("asks levels above beginner to mix new grammar with review", () => {
    const levels = ["beginner", "elementary", "intermediate", "upper-intermediate", "advanced"] as const;
    for (const difficulty of levels) {
      const context = buildGenerateContext({ direction: "la-en", difficulty, count: 3 });
      assert.equal(context.includes(GENERATE_NEW_AND_REVIEW_CONTEXT), difficulty !== "beginner", difficulty);
    }
    assert.match(GENERATE_NEW_AND_REVIEW_CONTEXT, /about half the sentences/);
    assert.match(GENERATE_NEW_AND_REVIEW_CONTEXT, /not in every sentence/);
  });

  // Checks that beginner and elementary specs allow relative clauses with qui, quae, quod but no other subordinate clauses.
  // Relative clauses were brought into these levels on purpose, and other clauses are still too hard for them.
  it("lets beginner and elementary use relative clauses with qui", () => {
    assert.match(GENERATE_LEVEL_CONTEXT.beginner, /relative clause in the present with qui, quae, quod/);
    assert.match(GENERATE_LEVEL_CONTEXT.elementary, /Relative clauses with qui, quae, quod are allowed/);
    assert.doesNotMatch(GENERATE_LEVEL_CONTEXT.elementary, /postquam, qui\)/);
    for (const level of ["beginner", "elementary"] as const) {
      assert.match(GENERATE_LEVEL_CONTEXT[level], /No other subordinate clauses|no other subordinate clauses/, level);
    }
  });

  // Checks that every beginner and elementary passage asks for a relative clause, using the passage wording, not the single-sentence one.
  // Students at these levels need to practise the qui clause regularly.
  it("asks for a relative clause in every beginner and elementary passage", () => {
    for (const difficulty of ["beginner", "elementary"] as const) {
      const context = buildGenerateContext({ direction: "la-en", difficulty, count: 3 });
      assert.ok(context.includes(GENERATE_RELATIVE_CLAUSE_CONTEXT.passage), difficulty);
      assert.ok(!context.includes(GENERATE_RELATIVE_CLAUSE_CONTEXT.single), difficulty);
    }
  });

  // Checks that single beginner sentences get a relative clause about a third of the time, and that the instruction is only added when picked.
  // A clause in every short sentence would make them all look the same, so it is only asked for some of the time.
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

  // Checks that no relative clause is forced at intermediate or advanced, or when the student set their own constructions or notes, while a theme alone does not stop it.
  // Higher levels already allow clauses, and a student's own grammar choices override the default.
  it("leaves relative clauses to the level rules above elementary and to the student's own grammar", () => {
    for (const difficulty of ["intermediate", "upper-intermediate", "advanced"] as const) {
      assert.equal(pickRelativeClause({ direction: "la-en", difficulty, count: 3 }, () => 0), false);
    }
    const passage = { direction: "la-en", difficulty: "beginner", count: 3 } as const;
    assert.equal(pickRelativeClause({ ...passage, constructions: ["ablative absolute"] }, () => 0), false);
    assert.equal(pickRelativeClause({ ...passage, notes: "only the dative" }, () => 0), false);
    assert.equal(pickRelativeClause({ ...passage, theme: "chariot races" }, () => 0.99), true);
  });

  // Checks that the Latin in the relative clause examples is all dictionary words.
  // These examples are sent to the model and must model valid Latin.
  it("uses only dictionary-attested Latin in the relative clause examples", () => {
    for (const text of Object.values(GENERATE_RELATIVE_CLAUSE_CONTEXT)) {
      const example = /Example: (.*)$/.exec(text)![1]!;
      assert.deepEqual(unknownLatinTokens(example), [], example);
    }
  });

  // Checks that the subject forms suggested for variety are all dictionary words.
  // The model will reuse these subjects, so made-up words would end up in passages.
  it("suggests only dictionary-attested subject forms", () => {
    const lemmas = GENERATE_SUBJECT_VARIETY_CONTEXT.match(/\(([^)]*)\)/g)!.join(" ");
    assert.deepEqual(unknownLatinTokens(lemmas), []);
  });

  // Checks that English to Latin requests include the rule for marking invariant nouns like sheep.
  // Without the marker, a student cannot tell whether sheep means one or many, so the Latin answer is ambiguous.
  it("asks to mark invariant English nouns for English→Latin", () => {
    const context = buildGenerateContext({ direction: "en-la", difficulty: "beginner", count: 1 });
    assert.ok(context.includes(GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT));
  });

  // Checks that Latin to English requests do not include the invariant noun rule.
  // The marker only helps when the student translates from English, and would clutter the Latin side.
  it("does not ask for invariant English noun markers for Latin→English", () => {
    const context = buildGenerateContext({ direction: "la-en", difficulty: "beginner", count: 1 });
    assert.ok(!context.includes(GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT));
  });
});

describe("unknownLatinTokens", () => {
  // Checks that attested inflected forms pass the dictionary check.
  // Valid Latin must not be flagged, or correct passages would be rejected.
  it("accepts attested inflected forms", () => {
    assert.deepEqual(unknownLatinTokens("Puella in forum ambulat."), []);
    assert.deepEqual(unknownLatinTokens("In horto canto."), []);
  });

  // Checks that a range of ordinary textbook sentences, including clauses, indirect speech and names, pass the dictionary check.
  // The check must accept the Latin a good passage actually uses, at every level.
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

  // Checks that the app's own curated example sentences (over 1000) pass the check, allowing at most one in 200 to be flagged.
  // This large sample of real Latin catches checks that are too strict, while allowing a few Greek forms the dictionary lacks.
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

  // Checks that made-up and malformed words (puellax, forums) are flagged by name.
  // Catching invented Latin is the purpose of the check.
  it("flags invented or malformed forms", () => {
    assert.deepEqual(unknownLatinTokens("Puellax foro ambulat."), ["puellax"]);
    assert.deepEqual(unknownLatinTokens("Puella in forums ambulat."), ["forums"]);
  });

  // Checks that a noun with the enclitic -que is accepted.
  // Puellaque is correct Latin, and the check must strip the enclitic before looking it up.
  it("accepts enclitic -que on a declined noun", () => {
    assert.deepEqual(unknownLatinTokens("Puer puellaque in horto ambulant."), []);
  });

  // Checks that a verb with the question enclitic -ne is accepted.
  // Questions with -ne are common in practice sentences.
  it("accepts enclitic -ne on a verb form", () => {
    assert.deepEqual(unknownLatinTokens("Ambulatne puella in forum?"), []);
  });

  // Checks that -que after a form ending in -uis (suisque) is accepted.
  // This ending pattern once confused the enclitic stripping.
  it("accepts enclitic -que after a form ending in -uis", () => {
    assert.deepEqual(unknownLatinTokens("Cum amicis suisque venit."), []);
  });

  // Checks that every English word in an English sentence that is not also Latin is flagged.
  // English left in the Latin field is a common model mistake and must be caught.
  it("flags every English word of an English sentence that is not also Latin", () => {
    assert.deepEqual(unknownLatinTokens("The girl walks."), ["the", "girl", "walks"]);
  });
});

describe("rectifyBilingualFields", () => {
  // Checks that when a Latin source request comes back with English and Latin swapped, the fields are swapped back.
  // The model sometimes swaps the fields, and the student would then be shown the answer.
  it("swaps when Latin→English fields are reversed", () => {
    const fixed = rectifyBilingualFields(
      "The girl walks in the garden.",
      "Puella in horto ambulat.",
      "la",
    );
    assert.equal(fixed.sourceText, "Puella in horto ambulat.");
    assert.equal(fixed.referenceTranslation, "The girl walks in the garden.");
  });

  // Checks that an English source request with swapped fields is also swapped back.
  // The same mistake happens in the other direction.
  it("swaps when English→Latin fields are reversed", () => {
    const fixed = rectifyBilingualFields(
      "Puella in horto ambulat.",
      "The girl walks in the garden.",
      "en",
    );
    assert.equal(fixed.sourceText, "The girl walks in the garden.");
    assert.equal(fixed.referenceTranslation, "Puella in horto ambulat.");
  });

  // Checks that correctly ordered fields are left alone.
  // The fix must only act when the fields are really swapped.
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

  // Checks that a Latin source sentence is validated and an invented word is reported on the sourceText field.
  // For Latin to English, the Latin is in the source, so that is the field to check.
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

  // Checks that for an English source, the Latin reference is validated and the bad word is reported on referenceTranslation.
  // For English to Latin, the Latin is the reference answer, which students are graded against.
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
