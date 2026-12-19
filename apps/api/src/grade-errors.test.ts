import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { polishGradeErrors, suggestReplacementToken } from "./grade-errors.ts";

describe("polishGradeErrors", () => {
  // Checks that an error whose issue only repeats the student's word (liberos) is rewritten into a real explanation with the fix libros.
  // The model sometimes echoes the span as its issue, which tells the student nothing about what went wrong.
  it("replaces an issue that only repeats the span", () => {
    const [out] = polishGradeErrors([{ span: "liberos", issue: "liberos", fix: "" }], {
      feedback: "Wrong word.",
      correctedTranslation: "Pueri libros in ludo legunt.",
      studentTranslation: "liberos",
    });
    assert.match(out.issue, /children.*books/i);
    assert.equal(out.fix, "libros");
    assert.notEqual(out.issue.trim().toLowerCase(), "liberos");
  });

  // Checks that the replacement word is found by lining up a full student sentence with the corrected one, and the liberos/libros explanation is produced.
  // Real grades come with whole sentences, so the fix must be picked from the right position, not just from a one-word answer.
  it("explains liberos vs libros on a full sentence", () => {
    const student = "Pueri in ludo liberos legunt.";
    const model = "Pueri libros in ludo legunt.";
    assert.equal(suggestReplacementToken("liberos", student, model), "libros");
    const [out] = polishGradeErrors([{ span: "liberos", issue: "liberos", fix: "" }], {
      feedback: "Wrong object.",
      correctedTranslation: model,
      studentTranslation: student,
    });
    assert.match(out.issue, /children.*books/i);
    assert.equal(out.fix, "libros");
  });

  // Checks that an error that already has a real issue and fix comes through unchanged.
  // The polishing step should only repair empty or echoed errors, never overwrite good feedback from the model.
  it("keeps a substantive issue and fix", () => {
    const entry = {
      span: "forum",
      issue: "missing preposition of motion toward",
      fix: "in forum",
    };
    assert.deepEqual(
      polishGradeErrors([entry], {
        feedback: "x",
        correctedTranslation: "Puella in forum ambulat.",
      }),
      [entry],
    );
  });
});
