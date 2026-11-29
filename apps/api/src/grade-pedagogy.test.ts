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
  it("maps score 7 to mostly_correct when the model said incorrect", () => {
    assert.equal(reconcileVerdictWithScore("incorrect", 7), "mostly_correct");
  });

  it("leaves aligned verdicts unchanged", () => {
    assert.equal(reconcileVerdictWithScore("mostly_correct", 8), "mostly_correct");
  });
});

describe("applyGradePedagogy - declension vs case", () => {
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
