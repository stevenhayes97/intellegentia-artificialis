import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gradeReportMarkdown, gradeReportTitle } from "./src/grade-report.ts";

describe("grade-report draft", () => {
  // Checks that the grade report draft in the web app includes the tutor-grading label and the student translation, and that the dispute title is built from the source sentence.
  // The student reviews this draft before sending, and it must match the format the API files as a GitHub issue.
  it("includes tutor-grading guidance in markdown", () => {
    const md = gradeReportMarkdown({
      kind: "report",
      direction: "la-en",
      difficulty: "beginner",
      grading: "literal",
      sourceText: "Puella cantat.",
      referenceTranslation: "The girl sings.",
      studentTranslation: "The girl sings.",
      grade: {
        score: 9,
        verdict: "mostly_correct",
        feedback: "Tiny wording issue.",
        correctedTranslation: "The girl sings.",
        nuanceNotes: [],
        errors: [],
      },
    });
    assert.match(md, /tutor-grading/);
    assert.match(md, /Student translation/);
    assert.equal(gradeReportTitle("dispute", "Puella cantat."), "Dispute grade: Puella cantat.");
  });
});
