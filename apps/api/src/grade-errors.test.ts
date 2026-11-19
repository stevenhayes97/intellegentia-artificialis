import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { polishGradeErrors, suggestReplacementToken } from "./grade-errors.ts";

describe("polishGradeErrors", () => {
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