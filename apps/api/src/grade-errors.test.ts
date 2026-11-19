import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { polishGradeErrors } from "./grade-errors.ts";

describe("polishGradeErrors", () => {
  it("replaces an issue that only repeats the span", () => {
    const [out] = polishGradeErrors([{ span: "liberos", issue: "liberos", fix: "" }], {
      feedback: "Wrong word.",
      correctedTranslation: "Pueri libros in ludo legunt.",
      studentTranslation: "liberos",
    });
    assert.match(out.issue, /one word|full sentence/i);
    assert.match(out.fix, /Pueri libros/);
    assert.notEqual(out.issue.trim().toLowerCase(), "liberos");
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