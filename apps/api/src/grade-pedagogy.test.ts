import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CORRECT_GRADE_FEEDBACK,
  GENERIC_GRADE_FEEDBACK,
  applyGradePedagogy,
  isUnhelpfulGradeFeedback,
  reconcileVerdictWithScore,
} from "./grade-pedagogy.ts";

describe("reconcileVerdictWithScore", () => {
  // Checks that a score of 7 labelled incorrect by the model is changed to mostly_correct.
  // The model sometimes gives a verdict that contradicts its own score, and students should see a verdict that matches the number.
  it("maps score 7 to mostly_correct when the model said incorrect", () => {
    assert.equal(reconcileVerdictWithScore("incorrect", 7), "mostly_correct");
  });

  // Checks that a verdict that already fits its score is left unchanged.
  // The reconciler should only fix contradictions, never override a consistent grade.
  it("leaves aligned verdicts unchanged", () => {
    assert.equal(reconcileVerdictWithScore("mostly_correct", 8), "mostly_correct");
  });
});

describe("applyGradePedagogy - declension vs case", () => {
  // Checks that generic feedback on in porto versus in portu is replaced with an explanation that the case (ablative) is right but the declension is wrong, and that porto is marked with the fix portu.
  // The tutor rules ask feedback to tell declension mistakes apart from case mistakes, and boilerplate like review the corrected translation does not teach anything.
  it("replaces generic feedback for in porto vs in portu", () => {
    const result = applyGradePedagogy(
      {
        score: 7,
        verdict: "incorrect",
        correctedTranslation: "Mercator pisces in portu emit.",
        feedback: GENERIC_GRADE_FEEDBACK,
        nuanceNotes: [],
        errors: [],
      },
      {
        direction: "en-la",
        studentTranslation: "Mercator pisces in porto emit",
        referenceTranslation: "Mercator pisces in portu emit.",
      },
    );

    assert.equal(result.verdict, "mostly_correct");
    assert.ok(isUnhelpfulGradeFeedback(GENERIC_GRADE_FEEDBACK));
    assert.ok(!isUnhelpfulGradeFeedback(result.feedback));
    assert.match(result.feedback, /ablative/i);
    assert.match(result.feedback, /declension/i);
    assert.match(result.feedback, /very close/i);
    assert.equal(result.errors[0]?.span, "porto");
    assert.equal(result.errors[0]?.fix, "portu");
  });

  // Checks that generic feedback on a correct answer is replaced with the standard correct-grade message.
  // A correct student should get clear praise, not a vague line suggesting they review something.
  it("replaces generic feedback on a correct grade", () => {
    const result = applyGradePedagogy(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "Pastor aquam ad oves portat.",
        feedback: GENERIC_GRADE_FEEDBACK,
        nuanceNotes: [],
        errors: [],
      },
      {
        direction: "en-la",
        studentTranslation: "Pastor aquam ad oves portat",
        referenceTranslation: "Pastor aquam ad oves portat.",
      },
    );

    assert.equal(result.verdict, "correct");
    assert.equal(result.feedback, CORRECT_GRADE_FEEDBACK);
  });

  // Checks that when a correct answer uses another valid word (ostium instead of ianuam), the feedback and a nuance note name both words instead of saying it matches.
  // Saying the answer matched the reference would be untrue, and naming the alternative teaches the student a second valid word.
  it("explains an accepted alternative word instead of claiming a match", () => {
    const result = applyGradePedagogy(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "Canis ad ostium latrat. Mater ostium aperit.",
        feedback: CORRECT_GRADE_FEEDBACK,
        nuanceNotes: [],
        errors: [],
      },
      {
        direction: "en-la",
        studentTranslation: "Canis ad ostium latrat. Mater ostium aperit.",
        referenceTranslation: "Canis ad ianuam latrat. Mater ianuam aperit.",
      },
    );

    assert.equal(result.verdict, "correct");
    assert.notEqual(result.feedback, CORRECT_GRADE_FEEDBACK);
    assert.match(result.feedback, /ostium/);
    assert.match(result.feedback, /ianuam/);
    assert.equal(result.nuanceNotes.length, 1);
    assert.match(result.nuanceNotes[0] ?? "", /ostium.*ianuam/);
  });

  // Checks that when the model's own note already names the alternative word, its feedback and notes are kept as they are.
  // Adding a second note saying the same thing would make the feedback repetitive.
  it("keeps a model note that already names the alternative", () => {
    const note = "ostium and ianua both mean “door.”";
    const result = applyGradePedagogy(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "Mater ostium aperit.",
        feedback: "Excellent work.",
        nuanceNotes: [note],
        errors: [],
      },
      {
        direction: "en-la",
        studentTranslation: "Mater ostium aperit",
        referenceTranslation: "Mater ianuam aperit.",
      },
    );

    assert.equal(result.feedback, "Excellent work.");
    assert.deepEqual(result.nuanceNotes, [note]);
  });

  // Checks that a different word order or added macrons count as the same wording as the reference.
  // Latin word order is flexible and macrons are optional, so these must not trigger an alternative-word note.
  it("treats word order and macrons as the same wording", () => {
    const result = applyGradePedagogy(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "",
        feedback: "",
        nuanceNotes: [],
        errors: [],
      },
      {
        direction: "en-la",
        studentTranslation: "Ianuam māter aperit",
        referenceTranslation: "Mater ianuam aperit.",
      },
    );

    assert.equal(result.feedback, CORRECT_GRADE_FEEDBACK);
    assert.deepEqual(result.nuanceNotes, []);
  });

  // Checks that specific feedback from the model, such as an explanation of portus, is not rewritten.
  // The fixes are only for generic feedback, and good explanations from the model must reach the student unchanged.
  it("does not rewrite specific model feedback", () => {
    const specific =
      "Portus is fourth declension; the ablative after in is portu, not porto.";
    const result = applyGradePedagogy(
      {
        score: 8,
        verdict: "mostly_correct",
        correctedTranslation: "Mercator pisces in portu emit.",
        feedback: specific,
        nuanceNotes: [],
        errors: [{ span: "porto", issue: "wrong ending", fix: "portu" }],
      },
      {
        direction: "en-la",
        studentTranslation: "Mercator pisces in porto emit",
        referenceTranslation: "Mercator pisces in portu emit.",
      },
    );

    assert.equal(result.feedback, specific);
  });
});
describe("applyGradePedagogy - inflected alternatives", () => {
  // Checks that no extra note is added when the model already explained an inflected alternative (magistra versus magister) by lemma.
  // The alternative check compares inflected forms, so it must also recognize a note that names the base word.
  it("does not add a second note when one names the lemma", () => {
    const note = "English “teacher” does not show gender, so magister and magistra are both correct here.";
    const result = applyGradePedagogy(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "Puella magistram videt.",
        feedback: "Correct.",
        nuanceNotes: [note],
        errors: [],
      },
      {
        direction: "en-la",
        studentTranslation: "Puella magistram videt.",
        referenceTranslation: "Puella magistrum videt.",
      },
    );
    assert.deepEqual(result.nuanceNotes, [note]);
  });
});
