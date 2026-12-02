import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  coerceMagisterReply,
  extractJsonObject,
  gradePrompt,
  gradeTranslation,
  magisterUserMessage,
  readGrading,
} from "./magister.ts";
import { NO_ATTEMPT_FEEDBACK } from "./attempt.ts";
import { CORRECT_GRADE_FEEDBACK } from "./grade-pedagogy.ts";

describe("coerceMagisterReply for generate", () => {
  const prompt = { workflow: "generate", sourceLanguage: "en", difficulty: "beginner", count: 1 };
  const sentence = { sourceText: "The girl loves the poet.", referenceTranslation: "Puella poetam amat." };

  for (const [label, reply] of [
    ["items with workflow", { workflow: "generate", sourceLanguage: "en", count: 1, items: [sentence] }],
    ["exercises", { exercises: [sentence] }],
    ["bare sentences", { sentences: [sentence] }],
    ["one flat sentence", { sourceLanguage: "en", targetLanguage: "la", ...sentence }],
  ] as const) {
    it(`wraps ${label} as a generate success`, () => {
      assert.deepEqual(coerceMagisterReply(reply, prompt), {
        ok: true,
        workflow: "generate",
        sentences: [label === "one flat sentence" ? reply : sentence],
      });
    });
  }

  it("leaves ok:false errors alone", () => {
    const reply = { ok: false, error: { code: "invalid_request", message: "x" } };
    assert.equal(coerceMagisterReply(reply, prompt), reply);
  });

  it("wraps lesson-style latin and english items", () => {
    const reply = {
      workflow: "generate",
      count: 1,
      items: [{ latin: "Puer in horto est.", english: "The boy is in the garden." }],
    };
    assert.deepEqual(coerceMagisterReply(reply, prompt), {
      ok: true,
      workflow: "generate",
      sentences: [
        {
          latin: "Puer in horto est.",
          english: "The boy is in the garden.",
          sourceText: "The boy is in the garden.",
          referenceTranslation: "Puer in horto est.",
        },
      ],
    });
  });

  it("maps latin source lessons with english glosses", () => {
    const laPrompt = { workflow: "generate", sourceLanguage: "la", difficulty: "beginner", count: 1 };
    const reply = {
      items: [{ latin: "Puella librum legit.", english: "The girl reads a book." }],
    };
    assert.deepEqual(coerceMagisterReply(reply, laPrompt).sentences[0], {
      latin: "Puella librum legit.",
      english: "The girl reads a book.",
      sourceText: "Puella librum legit.",
      referenceTranslation: "The girl reads a book.",
    });
  });

  it("does not treat a bare workflow echo as a complete payload", () => {
    const echo = {
      workflow: "generate",
      count: 1,
      items: [{ vocabulary: ["puer", "hortus"] }],
    };
    assert.notDeepEqual(coerceMagisterReply(echo, prompt), {
      ok: true,
      workflow: "generate",
      sentences: echo.items,
    });
    assert.equal(coerceMagisterReply(echo, prompt), echo);
  });
});

describe("coerceMagisterReply for grade", () => {
  it("wraps alternate grade keys into the Magister contract", () => {
    const prompt = { workflow: "grade" };
    const coerced = coerceMagisterReply(
      {
        score: 8,
        grade: "mostly_correct",
        correctedTranslation: "In horto cano.",
        errors: [{ student: "canto", expected: "cano", reason: "Use cano under literal grading." }],
      },
      prompt,
    ) as Record<string, unknown>;

    assert.equal(coerced.ok, true);
    assert.equal(coerced.workflow, "grade");
    assert.equal(coerced.verdict, "mostly_correct");
    assert.equal(coerced.score, 8);
    assert.match(String(coerced.feedback), /cano/i);
  });

  it("uses encouraging feedback when a perfect grade omits feedback", () => {
    const coerced = coerceMagisterReply(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "Pastor aquam ad oves portat.",
        errors: [],
      },
      { workflow: "grade" },
    ) as Record<string, unknown>;

    assert.equal(coerced.feedback, CORRECT_GRADE_FEEDBACK);
  });
});

describe("extractJsonObject", () => {
  it("parses prose before a JSON grade object", () => {
    const json = extractJsonObject(
      'I will grade this now.\n{"ok":true,"workflow":"grade","score":8,"verdict":"mostly_correct","correctedTranslation":"","feedback":"Good.","nuanceNotes":[],"errors":[]}',
    );
    assert.deepEqual(JSON.parse(json), {
      ok: true,
      workflow: "grade",
      score: 8,
      verdict: "mostly_correct",
      correctedTranslation: "",
      feedback: "Good.",
      nuanceNotes: [],
      errors: [],
    });
  });

  it("strips markdown fences", () => {
    const json = extractJsonObject('```json\n{"ok":true,"workflow":"grade","score":10,"verdict":"correct"}\n```');
    assert.deepEqual(JSON.parse(json), { ok: true, workflow: "grade", score: 10, verdict: "correct" });
  });

  it("ignores trailing prose after a leading JSON object", () => {
    const json = extractJsonObject(
      '{"ok":true,"workflow":"generate","sentences":[]}\n\nHere is your practice sentence.',
    );
    assert.deepEqual(JSON.parse(json), { ok: true, workflow: "generate", sentences: [] });
  });
});

describe("magisterUserMessage", () => {
  it("appends a stricter suffix on retry", () => {
    const prompt = { workflow: "generate", sourceLanguage: "en", difficulty: "beginner" };
    const first = magisterUserMessage(prompt);
    const retry = magisterUserMessage(prompt, { retry: true });
    assert.match(first, /Magister contract/);
    assert.match(retry, /previous reply was not valid Magister JSON/);
    assert.doesNotMatch(first, /previous reply was not valid Magister JSON/);
  });
});

describe("gradePrompt", () => {
  it("defaults an omitted grading style to literal", () => {
    const prompt = gradePrompt({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto canto.",
      referenceTranslation: "In horto cano.",
    });
    assert.equal(prompt.grading, "literal");
    assert.match(String(prompt.context), /strict grading/i);
    assert.doesNotMatch(String(prompt.context), /one valid rendering/i);
  });

  it("asks for lexical flexibility when grading is loose", () => {
    const prompt = gradePrompt({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto canto.",
      referenceTranslation: "In horto cano.",
      grading: "loose",
    });
    assert.equal(prompt.grading, "loose");
    assert.match(String(prompt.context), /one valid rendering/i);
  });

  it("asks for a close match when grading is literal", () => {
    const prompt = gradePrompt({
      direction: "la-en",
      difficulty: "intermediate",
      sourceText: "Puella rosas in horto carpit.",
      studentTranslation: "The girl plucks roses in the garden.",
      referenceTranslation: "The girl picks roses in the garden.",
      grading: "literal",
    });
    assert.equal(prompt.grading, "literal");
    assert.equal(prompt.difficulty, "intermediate");
    assert.equal(prompt.sourceLanguage, "la");
    assert.match(String(prompt.context), /idiomatic english/i);
    assert.doesNotMatch(String(prompt.context), /not a full match/i);
  });

  it("rejects an unknown grading style", () => {
    assert.throws(() => readGrading("word-for-word"), /grading must be literal or loose/);
  });
});

describe("gradeTranslation non-attempts", () => {
  const source = {
    direction: "en-la" as const,
    sourceText: "The girl walks into the forum.",
    referenceTranslation: "Puella in forum ambulat.",
  };

  it("does not leak the answer for a blank translation", async () => {
    const result = await gradeTranslation({
      ...source,
      studentTranslation: "   ",
    });
    assert.equal(result.ok, true);
    assert.equal(result.verdict, "needs_attempt");
    assert.equal(result.score, 0);
    assert.equal(result.correctedTranslation, "");
    assert.equal(result.feedback, NO_ATTEMPT_FEEDBACK);
    assert.equal(result.errors.length, 0);
    assert.doesNotMatch(result.feedback, /Puella/);
  });

  it("does not leak the answer for idk", async () => {
    const result = await gradeTranslation({
      ...source,
      studentTranslation: "idk",
    });
    assert.equal(result.verdict, "needs_attempt");
    assert.equal(result.correctedTranslation, "");
    assert.doesNotMatch(JSON.stringify(result), /in forum ambulat/i);
  });
});
