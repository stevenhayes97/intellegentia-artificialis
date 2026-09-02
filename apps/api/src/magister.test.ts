import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gradeTranslation } from "./magister.ts";
import { NO_ATTEMPT_FEEDBACK } from "./attempt.ts";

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
