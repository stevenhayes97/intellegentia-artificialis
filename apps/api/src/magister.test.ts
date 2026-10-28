import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateRequest, gradeTranslation } from "./magister.ts";
import { NO_ATTEMPT_FEEDBACK } from "./attempt.ts";

describe("generateRequest", () => {
  it("omits theme when it is missing or blank", () => {
    const beginner = {
      workflow: "generate",
      sourceLanguage: "en",
      count: 1,
      difficulty: "beginner",
    };
    assert.deepEqual(generateRequest("en-la", "beginner"), beginner);
    assert.deepEqual(generateRequest("en-la", "beginner", ""), beginner);
    assert.deepEqual(generateRequest("en-la", "beginner", "   "), beginner);
    assert.equal("theme" in generateRequest("la-en", "advanced"), false);
  });

  it("passes a trimmed theme through and keeps the other parameters", () => {
    assert.deepEqual(generateRequest("la-en", "intermediate", "  the garden  "), {
      workflow: "generate",
      sourceLanguage: "la",
      count: 1,
      difficulty: "intermediate",
      theme: "the garden",
    });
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
