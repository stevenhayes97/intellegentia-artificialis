import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyLexicalFlexibility, buildGradeContext, detectLexicalHits, tokenize, type GradeLike } from "./lexicon.ts";

function baseGrade(overrides: Partial<GradeLike> = {}): GradeLike {
  return {
    score: 6,
    verdict: "partial",
    correctedTranslation: "In horto cano.",
    feedback: "Use cano, not canto.",
    nuanceNotes: [],
    errors: [
      {
        span: "canto",
        issue: "wrong verb; the reference uses cano",
        fix: "cano",
      },
    ],
    ...overrides,
  };
}

describe("tokenize", () => {
  // Checks that tokenizing lowercases, strips macrons and drops punctuation.
  // Word comparisons between student and reference must not fail over macrons or a final full stop.
  it("strips macrons and punctuation", () => {
    assert.deepEqual(tokenize("In hortō canō."), ["in", "horto", "cano"]);
  });
});

describe("detectLexicalHits", () => {
  // Checks that cano versus canto for I sing in the garden is detected as a valid alternative to the reference, with the lemmas found on each side.
  // This is the rules' main example of two correct verbs, and the grading fixes depend on this detection.
  it("flags cano/canto for I sing in the garden", () => {
    const hits = detectLexicalHits({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto canto.",
      referenceTranslation: "In horto cano.",
    });
    const sing = hits.find((hit) => hit.set.id === "sing-cano-canto");
    assert.ok(sing);
    assert.equal(sing.studentFits, true);
    assert.equal(sing.alternativeToReference, true);
    assert.deepEqual(sing.latinLemmasInStudent, ["canto"]);
    assert.deepEqual(sing.latinLemmasInReference, ["cano"]);
  });

  // Checks that plucks in place of picks for carpit is detected as a valid alternative gloss of carpo.
  // Carpo has many correct English renderings, and the rules say not to insist on one.
  it("flags carpo when English uses a different valid gloss", () => {
    const hits = detectLexicalHits({
      direction: "la-en",
      sourceText: "Puella rosas in horto carpit.",
      studentTranslation: "The girl plucks roses in the garden.",
      referenceTranslation: "The girl picks roses in the garden.",
    });
    const carpo = hits.find((hit) => hit.set.id === "carpo");
    assert.ok(carpo);
    assert.equal(carpo.studentFits, true);
    assert.equal(carpo.alternativeToReference, true);
  });

  // Checks that canis (dog) is not mistaken for a form of the verb cano.
  // Matching by letters alone would wrongly treat a different word as an accepted synonym.
  it("does not treat canis (dog) as the verb cano", () => {
    const hits = detectLexicalHits({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "Canis in horto est.",
      referenceTranslation: "In horto cano.",
    });
    const sing = hits.find((hit) => hit.set.id === "sing-cano-canto");
    assert.ok(sing);
    assert.equal(sing.studentFits, false);
    assert.deepEqual(sing.latinLemmasInStudent, []);
  });

  // Checks that puellaque versus et puella is detected as a valid et/-que alternative.
  // The rules accept both ways of writing and in Latin, even under strict grading.
  it("flags et vs enclitic -que for the boy and the girl", () => {
    const hits = detectLexicalHits({
      direction: "en-la",
      sourceText: "The boy and the girl walk.",
      studentTranslation: "Puer puellaque ambulant.",
      referenceTranslation: "Puer et puella ambulant.",
    });
    const coord = hits.find((hit) => hit.set.id === "et-que");
    assert.ok(coord);
    assert.equal(coord.studentFits, true);
    assert.equal(coord.alternativeToReference, true);
    assert.deepEqual(coord.latinLemmasInStudent, ["que"]);
    assert.deepEqual(coord.latinLemmasInReference, ["et"]);
  });

  // Checks that usque is not read as a word ending in the enclitic -que.
  // Many Latin words end in -que without it meaning and, and those must not be treated as coordination.
  it("does not treat usque as enclitic -que coordination", () => {
    const hits = detectLexicalHits({
      direction: "en-la",
      sourceText: "The boy walks all the way.",
      studentTranslation: "Puer usque ambulat.",
      referenceTranslation: "Puer ambulat.",
    });
    assert.equal(
      hits.find((hit) => hit.set.id === "et-que"),
      undefined,
    );
  });

  // Checks that destroys is not accepted as a gloss for carpo.
  // The flexibility is limited to real meanings of the word, so a wrong sense must still count as wrong.
  it("does not treat destroy as a valid carpo gloss", () => {
    const hits = detectLexicalHits({
      direction: "la-en",
      sourceText: "Puella rosas in horto carpit.",
      studentTranslation: "The girl destroys roses in the garden.",
      referenceTranslation: "The girl picks roses in the garden.",
    });
    const carpo = hits.find((hit) => hit.set.id === "carpo");
    assert.ok(carpo);
    assert.equal(carpo.studentFits, false);
  });
});

describe("buildGradeContext", () => {
  // Checks that the grade context uses strict grading when no style is given.
  // Strict grading is the default, and the loose instructions must not appear.
  it("uses literal grading when the style is omitted", () => {
    const context = buildGradeContext({
      direction: "en-la",
      sourceText: "The girl walks.",
      studentTranslation: "Puella ambulat.",
      referenceTranslation: "Puella ambulat.",
    });
    assert.match(context, /strict grading/i);
    assert.doesNotMatch(context, /one valid rendering/i);
  });

  // Checks that loose grading adds the reminder that the reference is one valid rendering.
  // Lenient grading depends on the model being told to accept other valid wordings.
  it("includes the flexibility reminder when grading is loose", () => {
    const context = buildGradeContext({
      direction: "en-la",
      sourceText: "The girl walks.",
      studentTranslation: "Puella ambulat.",
      referenceTranslation: "Puella ambulat.",
      grading: "loose",
    });
    assert.match(context, /reference translation is one valid rendering/i);
  });

  // Checks that loose grading about singing adds a hint that cano and canto are both correct.
  // A specific hint makes the model far more reliable than a general reminder.
  it("adds a cano/canto hint when loose grading is about singing", () => {
    const context = buildGradeContext({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto canto.",
      referenceTranslation: "In horto cano.",
      grading: "loose",
    });
    assert.match(context, /cano and canto/i);
  });

  // Checks that loose grading of carpo adds a hint that names gather as a valid sense.
  // The model needs to know the student's word is acceptable for this verb.
  it("adds a carpo hint when loose grading sees carpo", () => {
    const context = buildGradeContext({
      direction: "la-en",
      sourceText: "Puella rosas in horto carpit.",
      studentTranslation: "The girl gathers roses in the garden.",
      referenceTranslation: "The girl picks roses in the garden.",
      grading: "loose",
    });
    assert.match(context, /carpo/i);
    assert.match(context, /gather/i);
  });

  // Checks that literal grading tells the model to stay with the reference and that a synonym is not a full match.
  // Strict grading caps near-synonyms at mostly correct, and the model must be told that.
  it("tells the grader to stay with the reference when grading is literal", () => {
    const context = buildGradeContext({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto canto.",
      referenceTranslation: "In horto cano.",
      grading: "literal",
    });
    assert.match(context, /strict grading/i);
    assert.match(context, /not a full match/i);
    assert.doesNotMatch(context, /one valid rendering/i);
  });

  // Checks that strict Latin-to-English grading asks for idiomatic English and explains the dative of possession, without the not-a-full-match rule.
  // My name is Stephanus is the correct English for Nomen mihi est Stephanus, and strict grading must not demand a calque.
  it("asks for idiomatic English when strict grading is Latin to English", () => {
    const context = buildGradeContext({
      direction: "la-en",
      sourceText: "Nomen mihi est Stephanus.",
      studentTranslation: "My name is Stephanus.",
      referenceTranslation: "The name to me is Stephanus.",
      grading: "literal",
    });
    assert.match(context, /idiomatic english/i);
    assert.match(context, /mihi nomen est/i);
    assert.doesNotMatch(context, /not a full match/i);
  });
});

describe("applyLexicalFlexibility", () => {
  // Checks that under loose grading, canto against a cano reference is raised to 10 and correct, with errors removed and a note naming both verbs.
  // The model often penalizes a valid synonym, and lenient grading must correct that.
  it("accepts in horto canto against a cano reference and acknowledges both", () => {
    const result = applyLexicalFlexibility(baseGrade(), {
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto canto.",
      referenceTranslation: "In horto cano.",
      grading: "loose",
    });
    assert.equal(result.score, 10);
    assert.equal(result.verdict, "correct");
    assert.equal(result.errors.length, 0);
    assert.equal(result.correctedTranslation, "In horto canto.");
    assert.ok(result.nuanceNotes.some((note) => /cano/i.test(note) && /canto/i.test(note)));
  });

  // Checks that a different word order (Canto in horto) is still accepted as correct.
  // Latin word order is flexible, so the synonym fix must not require the reference order.
  it("accepts Canto in horto (word-order variation)", () => {
    const result = applyLexicalFlexibility(baseGrade(), {
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "Canto in horto.",
      referenceTranslation: "In horto cano.",
      grading: "loose",
    });
    assert.equal(result.verdict, "correct");
    assert.equal(result.correctedTranslation, "Canto in horto.");
  });

  // Checks that cano against a canto reference is also accepted under loose grading.
  // The alternative works both ways, whichever word the reference used.
  it("accepts in horto cano against a canto reference", () => {
    const result = applyLexicalFlexibility(
      baseGrade({
        correctedTranslation: "In horto canto.",
        feedback: "Use canto, not cano.",
        errors: [
          {
            span: "cano",
            issue: "wrong verb; the reference uses canto",
            fix: "canto",
          },
        ],
      }),
      {
        direction: "en-la",
        sourceText: "I sing in the garden.",
        studentTranslation: "in horto cano",
        referenceTranslation: "In horto canto.",
        grading: "loose",
      },
    );
    assert.equal(result.verdict, "correct");
    assert.equal(result.errors.length, 0);
  });

  // Checks that a real case error (hortum for horto) is kept while the synonym complaint about canto is dropped and the score stays below 9.
  // Flexibility must only remove complaints about valid synonyms, never hide real grammar mistakes.
  it("keeps a real case error while dropping a synonym-only complaint", () => {
    const result = applyLexicalFlexibility(
      baseGrade({
        score: 5,
        verdict: "partial",
        errors: [
          {
            span: "hortum",
            issue: "location needs ablative, not accusative of motion",
            fix: "horto",
          },
          {
            span: "canto",
            issue: "should be cano",
            fix: "cano",
          },
        ],
      }),
      {
        direction: "en-la",
        sourceText: "I sing in the garden.",
        studentTranslation: "In hortum canto.",
        referenceTranslation: "In horto cano.",
        grading: "loose",
      },
    );
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0]?.span, "hortum");
    assert.ok(result.score < 9);
    assert.ok(result.nuanceNotes.some((note) => /canto/i.test(note)));
  });

  // Checks that pluck, gather and enjoy are each accepted for carpo under loose grading, with errors removed and a note about carpo.
  // The rules list these senses as correct when they fit the sentence.
  it("accepts pluck, gather, and enjoy as contextual English for carpo", () => {
    for (const studentTranslation of [
      "The girl plucks roses in the garden.",
      "The girl gathers roses in the garden.",
      "The girl enjoys roses in the garden.",
    ]) {
      const result = applyLexicalFlexibility(
        {
          score: 4,
          verdict: "partial",
          correctedTranslation: "The girl picks roses in the garden.",
          feedback: "Use picks, not that verb.",
          nuanceNotes: [],
          errors: [
            {
              span: studentTranslation.includes("pluck")
                ? "plucks"
                : studentTranslation.includes("gather")
                  ? "gathers"
                  : "enjoys",
              issue: "does not match the reference picks",
              fix: "picks",
            },
          ],
        },
        {
          direction: "la-en",
          sourceText: "Puella rosas in horto carpit.",
          studentTranslation,
          referenceTranslation: "The girl picks roses in the garden.",
          grading: "loose",
        },
      );
      assert.equal(result.verdict, "correct", studentTranslation);
      assert.equal(result.errors.length, 0, studentTranslation);
      assert.ok(result.nuanceNotes.some((note) => /carpo/i.test(note)));
    }
  });

  // Checks that destroy for carpo keeps its incorrect verdict, score and error.
  // A wrong sense must not be upgraded just because carpo has several meanings.
  it("does not upgrade destroy for carpo", () => {
    const result = applyLexicalFlexibility(
      {
        score: 2,
        verdict: "incorrect",
        correctedTranslation: "The girl picks roses in the garden.",
        feedback: "Destroy misses the sense of carpit.",
        nuanceNotes: [],
        errors: [
          {
            span: "destroys",
            issue: "wrong sense of carpo",
            fix: "picks or plucks",
          },
        ],
      },
      {
        direction: "la-en",
        sourceText: "Puella rosas in horto carpit.",
        studentTranslation: "The girl destroys roses in the garden.",
        referenceTranslation: "The girl picks roses in the garden.",
      },
    );
    assert.equal(result.verdict, "incorrect");
    assert.equal(result.score, 2);
    assert.equal(result.errors.length, 1);
  });

  // Checks that when the model already gave a synonym full marks, a note saying both are correct is added.
  // The student should learn that both words work, not think their word was the only answer.
  it("adds a nuance note when the model already scored a synonym as correct", () => {
    const result = applyLexicalFlexibility(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "In horto canto.",
        feedback: "Good.",
        nuanceNotes: [],
        errors: [],
      },
      {
        direction: "en-la",
        sourceText: "I sing in the garden.",
        studentTranslation: "In horto canto.",
        referenceTranslation: "In horto cano.",
        grading: "loose",
      },
    );
    assert.equal(result.verdict, "correct");
    assert.ok(result.nuanceNotes.some((note) => /both/i.test(note)));
  });

  // Checks that puellaque against an et reference is fully correct even under literal grading, with a note about et and -que.
  // The rules say both forms of and are correct even under strict grading.
  it("accepts puellaque when the reference used et under literal grading", () => {
    const result = applyLexicalFlexibility(
      {
        score: 6,
        verdict: "partial",
        correctedTranslation: "Puer et puella ambulant.",
        feedback: "Use et, not enclitic -que.",
        nuanceNotes: [],
        errors: [
          {
            span: "puellaque",
            issue: "the reference uses et for and",
            fix: "et puella",
          },
        ],
      },
      {
        direction: "en-la",
        sourceText: "The boy and the girl walk.",
        studentTranslation: "Puer puellaque ambulant.",
        referenceTranslation: "Puer et puella ambulant.",
        grading: "literal",
      },
    );
    assert.equal(result.score, 10);
    assert.equal(result.verdict, "correct");
    assert.equal(result.errors.length, 0);
    assert.equal(result.correctedTranslation, "Puer puellaque ambulant.");
    assert.ok(result.nuanceNotes.some((note) => /et/i.test(note) && /que/i.test(note)));
  });

  // Checks that et against a -que reference is correct under loose grading.
  // The et/-que equivalence must work in both directions.
  it("accepts et when the reference used enclitic -que under loose grading", () => {
    const result = applyLexicalFlexibility(
      {
        score: 5,
        verdict: "partial",
        correctedTranslation: "Puer puellaque ambulant.",
        feedback: "Attach -que to the second noun.",
        nuanceNotes: [],
        errors: [
          {
            span: "et",
            issue: "reference uses enclitic -que",
            fix: "puellaque",
          },
        ],
      },
      {
        direction: "en-la",
        sourceText: "The boy and the girl walk.",
        studentTranslation: "Puer et puella ambulant.",
        referenceTranslation: "Puer puellaque ambulant.",
        grading: "loose",
      },
    );
    assert.equal(result.verdict, "correct");
    assert.equal(result.errors.length, 0);
  });

  // Checks that tum against a deinde reference is raised to a correct 10 under loose grading.
  // Both words mean then, and lenient grading accepts valid synonyms.
  it("accepts tum when the reference used deinde under loose grading", () => {
    const result = applyLexicalFlexibility(
      {
        score: 6,
        verdict: "partial",
        correctedTranslation: "Deinde puer currit.",
        feedback: "Wrong word for then.",
        nuanceNotes: [],
        errors: [{ span: "tum", issue: "expected deinde", fix: "deinde" }],
      },
      {
        direction: "en-la",
        sourceText: "Then the boy runs.",
        studentTranslation: "Tum puer currit.",
        referenceTranslation: "Deinde puer currit.",
        grading: "loose",
      },
    );
    assert.equal(result.verdict, "correct");
    assert.equal(result.score, 10);
    assert.equal(result.errors.length, 0);
    assert.equal(result.correctedTranslation, "Tum puer currit.");
  });

  // Checks that under literal grading, a harsh score of 3 for tum versus deinde is raised to 8 mostly_correct, with the error kept.
  // Strict grading should mark a synonym as a small miss, not punish it like a wrong answer.
  it("caps a harsh model penalty to mostly_correct when only tum vs deinde differs under literal grading", () => {
    const result = applyLexicalFlexibility(
      {
        score: 3,
        verdict: "partial",
        correctedTranslation: "Deinde puer currit.",
        feedback: "tum is not deinde.",
        nuanceNotes: [],
        errors: [{ span: "tum", issue: "wrong synonym", fix: "deinde" }],
      },
      {
        direction: "en-la",
        sourceText: "Then the boy runs.",
        studentTranslation: "Tum puer currit.",
        referenceTranslation: "Deinde puer currit.",
        grading: "literal",
      },
    );
    assert.equal(result.score, 8);
    assert.equal(result.verdict, "mostly_correct");
    assert.equal(result.correctedTranslation, "Deinde puer currit.");
    assert.ok(result.errors.some((error) => error.span === "tum" && error.fix === "deinde"));
  });

  // Checks that under literal grading, a full mark for canto against cano is lowered to 8 mostly_correct, with an error, feedback and a note explaining strict grading.
  // The rules say a near-synonym is not a full match under strict grading, even if the model gave full marks.
  it("does not treat canto as a full match when grading is literal", () => {
    const result = applyLexicalFlexibility(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "In horto canto.",
        feedback: "Good.",
        nuanceNotes: [],
        errors: [],
      },
      {
        direction: "en-la",
        sourceText: "I sing in the garden.",
        studentTranslation: "In horto canto.",
        referenceTranslation: "In horto cano.",
        grading: "literal",
      },
    );
    assert.equal(result.score, 8);
    assert.equal(result.verdict, "mostly_correct");
    assert.equal(result.correctedTranslation, "In horto cano.");
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0]?.span, "canto");
    assert.equal(result.errors[0]?.fix, "cano");
    assert.match(result.feedback, /strict grading expects cano, not canto/i);
    assert.ok(result.nuanceNotes.some((note) => /strict grading/i.test(note)));
  });

  // Checks that the reference verb itself stays fully correct under literal grading.
  // The strict cap must only apply to synonyms, never to the reference wording.
  it("keeps the reference lemma fully correct under literal grading", () => {
    const result = applyLexicalFlexibility(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "In horto cano.",
        feedback: "Good.",
        nuanceNotes: [],
        errors: [],
      },
      {
        direction: "en-la",
        sourceText: "I sing in the garden.",
        studentTranslation: "In horto cano.",
        referenceTranslation: "In horto cano.",
        grading: "literal",
      },
    );
    assert.equal(result.score, 10);
    assert.equal(result.verdict, "correct");
    assert.equal(result.errors.length, 0);
  });

  // Checks that a different valid English gloss (plucks for picks) is not penalized under strict Latin-to-English grading.
  // Strict Latin-to-English grading asks for natural English, not the exact words of the reference.
  it("does not penalize a different English gloss under strict Latin to English", () => {
    const result = applyLexicalFlexibility(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "The girl plucks roses in the garden.",
        feedback: "Good.",
        nuanceNotes: [],
        errors: [],
      },
      {
        direction: "la-en",
        sourceText: "Puella rosas in horto carpit.",
        studentTranslation: "The girl plucks roses in the garden.",
        referenceTranslation: "The girl picks roses in the garden.",
        grading: "literal",
      },
    );
    assert.equal(result.verdict, "correct");
    assert.equal(result.score, 10);
    assert.equal(result.errors.length, 0);
  });

  // Checks that a needs_attempt result is not changed.
  // A non-attempt must stay a non-attempt, and must not be upgraded or given the answer.
  it("leaves a needs_attempt result unchanged", () => {
    const grade: GradeLike = {
      score: 0,
      verdict: "needs_attempt",
      correctedTranslation: "",
      feedback: "Please try an honest translation first.",
      nuanceNotes: [],
      errors: [],
    };
    const result = applyLexicalFlexibility(grade, {
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "idk",
      referenceTranslation: "In horto cano.",
    });
    assert.equal(result.verdict, "needs_attempt");
    assert.equal(result.correctedTranslation, "");
    assert.equal(result.errors.length, 0);
  });
});

describe("gender-ambiguous nouns (teacher → magister / magistra)", () => {
  const strictMiss = (span: string, fix: string): GradeLike => ({
    score: 8,
    verdict: "mostly_correct",
    correctedTranslation: "Magister librum legit.",
    feedback: `Strict grading expects ${fix}, not ${span}.`,
    nuanceNotes: [],
    errors: [{ span, issue: "strict grading expects the reference word", fix }],
  });

  // Checks that magistra against a magister reference gets full marks under strict grading when English teacher does not show gender, with a note naming both.
  // English hides the gender here, so either Latin form is right and the student must not lose marks.
  it("gives full credit for magistra against a magister reference under strict grading", () => {
    const result = applyLexicalFlexibility(strictMiss("magistra", "magister"), {
      direction: "en-la",
      sourceText: "The teacher reads a book.",
      studentTranslation: "Magistra librum legit.",
      referenceTranslation: "Magister librum legit.",
      grading: "literal",
    });
    assert.equal(result.score, 10);
    assert.equal(result.verdict, "correct");
    assert.equal(result.errors.length, 0);
    assert.equal(result.correctedTranslation, "Magistra librum legit.");
    assert.ok(result.nuanceNotes.some((note) => /magister/.test(note) && /magistra/.test(note)));
  });

  // Checks that an inflected feminine form (magistram for magistrum) is accepted under lenient grading.
  // The gender rule must work for every case form, not only the nominative.
  it("accepts an inflected feminine form (magistram) under lenient grading", () => {
    const result = applyLexicalFlexibility(strictMiss("magistram", "magistrum"), {
      direction: "en-la",
      sourceText: "The girl sees the teacher.",
      studentTranslation: "Puella magistram videt.",
      referenceTranslation: "Puella magistrum videt.",
      grading: "loose",
    });
    assert.equal(result.verdict, "correct");
    assert.equal(result.errors.length, 0);
  });

  // Checks that an adjective agreement error with the chosen gender (magistra bonus) is kept.
  // Choosing the feminine is fine, but the rest of the sentence must then agree with it.
  it("keeps an agreement error on the chosen gender", () => {
    const result = applyLexicalFlexibility(
      {
        score: 7,
        verdict: "mostly_correct",
        correctedTranslation: "Magistra bona librum legit.",
        feedback: "bonus must agree with magistra.",
        nuanceNotes: [],
        errors: [{ span: "magistra bonus", issue: "adjective does not agree in gender", fix: "magistra bona" }],
      },
      {
        direction: "en-la",
        sourceText: "The good teacher reads a book.",
        studentTranslation: "Magistra bonus librum legit.",
        referenceTranslation: "Magister bonus librum legit.",
        grading: "literal",
      },
    );
    assert.equal(result.errors.length, 1);
    assert.notEqual(result.verdict, "correct");
  });

  // Checks that the gender rule does not apply when the English shows the gender (his book), so magistra is still marked as a miss.
  // When the English makes the gender clear, the other gender is a real error.
  it("does not apply when the English gives the gender", () => {
    const input = {
      direction: "en-la" as const,
      sourceText: "The teacher reads his book.",
      studentTranslation: "Magistra librum suum legit.",
      referenceTranslation: "Magister librum suum legit.",
      grading: "literal" as const,
    };
    assert.ok(!detectLexicalHits(input).some((hit) => hit.set.genderPair));
    const result = applyLexicalFlexibility(strictMiss("magistra", "magister"), input);
    assert.equal(result.errors.length, 1);
    assert.equal(result.score, 8);
  });

  // Checks that the strict grading context includes a hint that amicus and amica both get full credit when English hides the gender.
  // Telling the model up front makes it grade these correctly instead of relying on the fix afterwards.
  it("adds the gender hint to the strict grading context", () => {
    const context = buildGradeContext({
      direction: "en-la",
      sourceText: "My friend walks to the forum.",
      studentTranslation: "Amica mea ad forum ambulat.",
      referenceTranslation: "Amicus meus ad forum ambulat.",
    });
    assert.match(context, /amicus and amica/);
    assert.match(context, /full credit under strict or lenient/);
  });
});
