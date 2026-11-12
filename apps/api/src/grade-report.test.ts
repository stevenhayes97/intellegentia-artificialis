import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createGradeReportIssue,
  gradeReportBody,
  gradeReportTitle,
  readGradeReportBody,
  type GradeReportInput,
} from "./grade-report.ts";

const sampleInput: GradeReportInput = {
  kind: "dispute",
  direction: "en-la",
  difficulty: "beginner",
  grading: "literal",
  sourceText: "The farmer walks.",
  referenceTranslation: "Agricola ambulat.",
  studentTranslation: "Agricola ambulat.",
  sentenceId: "sent_1",
  comment: "I think this should be fully correct.",
  grade: {
    score: 7,
    verdict: "mostly_correct",
    feedback: "Word order.",
    correctedTranslation: "Agricola ambulat.",
    nuanceNotes: ["cano and canto differ under strict grading."],
    errors: [{ span: "ambulat", issue: "synonym", fix: "use gradior" }],
  },
};

describe("grade-report", () => {
  it("builds a title and markdown body", () => {
    assert.match(gradeReportTitle(sampleInput), /^Dispute grade:/);
    const body = gradeReportBody(sampleInput);
    assert.match(body, /tutor-grading/);
    assert.match(body, /Student translation/);
    assert.match(body, /Reference translation/);
    assert.match(body, /Reporter comment/);
    assert.match(body, /I think this should be fully correct/);
  });

  it("parses a valid request body", () => {
    const parsed = readGradeReportBody({
      kind: "report",
      direction: "la-en",
      difficulty: "intermediate",
      grading: "loose",
      sourceText: "Puer ridet.",
      referenceTranslation: "The boy laughs.",
      studentTranslation: "The boy smiles.",
      grade: {
        score: 5,
        verdict: "partial",
        feedback: "Meaning differs.",
        correctedTranslation: "The boy laughs.",
        nuanceNotes: [],
        errors: [],
      },
    });
    assert.equal(parsed.kind, "report");
    assert.equal(parsed.grading, "loose");
    assert.equal(parsed.grade.score, 5);
  });

  it("rejects missing student translation", () => {
    assert.throws(
      () =>
        readGradeReportBody({
          kind: "dispute",
          direction: "en-la",
          sourceText: "Hi",
          studentTranslation: "   ",
          grade: { score: 0, verdict: "incorrect", feedback: "", correctedTranslation: "", nuanceNotes: [], errors: [] },
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /studentTranslation/);
        return true;
      },
    );
  });

  it("creates a GitHub issue via fetch", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify({ html_url: "https://github.com/o/r/issues/42", number: 42 }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    const result = await createGradeReportIssue(sampleInput, {
      repo: "o/r",
      token: "ghs_test",
      fetchImpl,
    });

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.issueNumber, 42);
      assert.equal(result.issueUrl, "https://github.com/o/r/issues/42");
    }
    assert.equal(calls.length, 1);
    const body = JSON.parse(String(calls[0]?.init?.body));
    assert.deepEqual(body.labels, ["tutor-grading"]);
  });
});
