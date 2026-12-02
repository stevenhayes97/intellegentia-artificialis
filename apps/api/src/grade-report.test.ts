import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createGradeReportIssue,
  ensureGradeReportLabel,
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
  studentTranslation: "Agricola graditur.",
  sentenceId: "sent_1",
  comment: "I think this should be fully correct.",
  grade: {
    score: 7,
    verdict: "mostly_correct",
    feedback: "Close: the reference uses ambulat.",
    correctedTranslation: "Agricola ambulat.",
    nuanceNotes: ["gradior and ambulo both mean walk; strict grading follows the reference."],
    errors: [{ span: "graditur", issue: "synonym", fix: "ambulat" }],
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

  it("ensures the tutor-grading label before creating an issue", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      const method = init?.method ?? "GET";
      calls.push(`${method} ${target}`);
      if (target.includes("/labels/") && method === "GET") {
        return new Response("Not Found", { status: 404 });
      }
      if (target.endsWith("/labels") && method === "POST") {
        return new Response(JSON.stringify({ name: "tutor-grading" }), { status: 201 });
      }
      if (target.endsWith("/issues") && method === "POST") {
        return new Response(JSON.stringify({ html_url: "https://github.com/o/r/issues/42", number: 42 }), {
          status: 201,
        });
      }
      return new Response("unexpected", { status: 500 });
    }) as typeof fetch;

    const result = await createGradeReportIssue(sampleInput, {
      repo: "o/r",
      token: "ghs_test",
      fetchImpl,
    });

    assert.equal(result.ok, true);
    assert.ok(calls.some((c) => c.includes("/labels/") && c.startsWith("GET ")));
    assert.ok(calls.some((c) => c.includes("/labels") && c.startsWith("POST ") && !c.includes("/labels/")));
  });

  it("ensureGradeReportLabel is idempotent when the label exists", async () => {
    const fetchImpl = (async (url: string | URL | Request) => {
      if (String(url).includes("/labels/tutor-grading")) {
        return new Response(JSON.stringify({ name: "tutor-grading" }), { status: 200 });
      }
      return new Response("unexpected", { status: 500 });
    }) as typeof fetch;

    const result = await ensureGradeReportLabel({ repo: "o/r", token: "t", fetchImpl });
    assert.deepEqual(result, { ok: true });
  });

  it("creates a GitHub issue via fetch", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      const method = init?.method ?? "GET";
      calls.push({ url: target, init });
      if (target.includes("/labels/") && method === "GET") {
        return new Response(JSON.stringify({ name: "tutor-grading" }), { status: 200 });
      }
      if (target.endsWith("/issues") && method === "POST") {
        return new Response(JSON.stringify({ html_url: "https://github.com/o/r/issues/42", number: 42 }), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("unexpected", { status: 500 });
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
    const issueCall = calls.find((c) => c.url.endsWith("/issues"));
    assert.ok(issueCall);
    const body = JSON.parse(String(issueCall?.init?.body));
    assert.deepEqual(body.labels, ["tutor-grading"]);
  });
});
