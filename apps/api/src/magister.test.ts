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
    // For each reply shape the model has been seen to use (items, exercises, bare sentences, one flat sentence), checks that it is wrapped into a standard generate success.
    // The model does not always follow the exact contract, and rescuing a usable reply avoids failing the request or paying for a retry.
    it(`wraps ${label} as a generate success`, () => {
      assert.deepEqual(coerceMagisterReply(reply, prompt), {
        ok: true,
        workflow: "generate",
        sentences: [label === "one flat sentence" ? reply : sentence],
      });
    });
  }

  // Checks that an ok false error reply is returned unchanged.
  // Real errors from the model must reach the client, not be disguised as a success.
  it("leaves ok:false errors alone", () => {
    const reply = { ok: false, error: { code: "invalid_request", message: "x" } };
    assert.equal(coerceMagisterReply(reply, prompt), reply);
  });

  // Checks that lesson-style items with latin and english fields are mapped so that, for en-la, the English is the source and the Latin the reference.
  // The model sometimes labels fields by language, and the direction decides which side the student translates.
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

  // Checks that for a Latin source request, latin becomes the source text and english the reference.
  // This is the reverse mapping, and getting it wrong would show students the answer instead of the question.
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

  // Checks that a reply that only echoes the workflow with vocabulary and no sentences is not treated as a success.
  // Wrapping an echo would hand the web app a sentence with no text, so it must fail and be handled as a bad reply.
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
  // Checks that a grade reply using other key names (grade for verdict, errors with student, expected and reason) is mapped to the grade contract, with feedback built from the errors.
  // The model sometimes renames grade fields, and the student should still see a usable grade.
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

  // Checks that a perfect grade with no feedback gets the standard encouraging message.
  // A full score should come with praise, not an empty feedback box.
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
  // Checks that a JSON grade object is found and parsed even with prose before it.
  // The model sometimes says something before the JSON, and that should not fail the whole request.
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

  // Checks that markdown code fences around the JSON are removed before parsing.
  // Fenced replies are a common model habit and would otherwise fail to parse.
  it("strips markdown fences", () => {
    const json = extractJsonObject('```json\n{"ok":true,"workflow":"grade","score":10,"verdict":"correct"}\n```');
    assert.deepEqual(JSON.parse(json), { ok: true, workflow: "grade", score: 10, verdict: "correct" });
  });

  // Checks that prose after a leading JSON object is ignored.
  // Trailing chatter after the JSON must not break parsing.
  it("ignores trailing prose after a leading JSON object", () => {
    const json = extractJsonObject(
      '{"ok":true,"workflow":"generate","sentences":[]}\n\nHere is your practice sentence.',
    );
    assert.deepEqual(JSON.parse(json), { ok: true, workflow: "generate", sentences: [] });
  });
});

describe("magisterUserMessage", () => {
  // Checks that the user message names the Magister contract, and that a retry adds a stricter note saying the previous reply was not valid JSON.
  // On a retry the model needs to be told what went wrong, while the first attempt should not carry that warning.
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
  // Checks that a grade request with no grading style becomes literal and gets the strict grading instructions.
  // Strict grading is the documented default, and the loose wording must not leak into it.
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

  // Checks that loose grading tells the model the reference is one valid rendering among several.
  // Lenient grading only works if the model is told to accept near-synonyms instead of matching the reference word for word.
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

  // Checks that literal Latin-to-English grading asks for idiomatic English and keeps the difficulty and source language, without the English-to-Latin strict wording.
  // Strict Latin-to-English grading must still accept natural English, not demand calques.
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

  // Checks that an unknown grading style is rejected with a message naming literal and loose.
  // An unknown style would leave grading behavior undefined.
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

  // Checks that a blank translation gets needs_attempt, score 0, no corrected translation, the standard request to try, and no part of the answer.
  // The tutor must not reveal the answer to a student who has not tried, and this path makes no model call.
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

  // Checks that idk gets needs_attempt with no corrected translation and nothing from the reference anywhere in the reply.
  // A student typing idk to get the answer must not receive it anywhere in the response.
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
