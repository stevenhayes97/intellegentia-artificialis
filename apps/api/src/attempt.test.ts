import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isNonAttempt } from "./attempt.ts";

const forum = {
  sourceText: "The girl walks into the forum.",
  direction: "en-la" as const,
};

describe("isNonAttempt", () => {
  // Checks that empty, whitespace-only and placeholder answers (?, ..., …) count as non-attempts.
  // The tutor must ask the student to try before grading, instead of spending a paid call or revealing the answer.
  it("treats blanks and placeholder noise as non-attempts", () => {
    for (const studentTranslation of ["", "   ", "\n\t", "?", "???", "...", "…"]) {
      assert.equal(isNonAttempt(studentTranslation, forum), true, JSON.stringify(studentTranslation));
    }
  });

  // Checks that give-ups and answer requests (idk, I don't know, give me the answer, help, skip) count as non-attempts in any case.
  // These are the common ways students ask for the answer, and the rules say the tutor must not reveal it without an honest attempt.
  it("treats give-ups and answer requests as non-attempts", () => {
    for (const studentTranslation of [
      "idk",
      "IDK",
      "I don't know",
      "I do not know.",
      "dunno",
      "unsure",
      "not sure",
      "I'm not sure",
      "no idea",
      "give me the answer",
      "Give me the answer!",
      "what's the answer",
      "just tell me the answer",
      "help",
      "skip",
    ]) {
      assert.equal(isNonAttempt(studentTranslation, forum), true, studentTranslation);
    }
  });

  // Checks that short or fragmentary translations, even ones that start with idk, count as real attempts.
  // Partial work should be graded and corrected, not rejected as if the student had given up.
  it("counts fragmentary translations as honest attempts", () => {
    for (const studentTranslation of [
      "Puella forum",
      "girl walk",
      "puella",
      "in forum",
      "The girl",
      "idk puella forum",
    ]) {
      assert.equal(isNonAttempt(studentTranslation, forum), false, studentTranslation);
    }
  });

  // Checks that I don't know is accepted as a translation when the Latin source is Nescio, while give me the answer is still a non-attempt.
  // When the sentence really means I don't know, that is the correct answer and must be graded.
  it("grades I don't know when the Latin source means that", () => {
    assert.equal(
      isNonAttempt("I don't know", {
        sourceText: "Nescio.",
        direction: "la-en",
      }),
      false,
    );
    assert.equal(
      isNonAttempt("give me the answer", {
        sourceText: "Nescio.",
        direction: "la-en",
      }),
      true,
    );
  });

  // Checks that I don't know is still a non-attempt when translating English into Latin, even if the English sentence means that.
  // In that direction the student must write Latin, so typing the English phrase is not an attempt.
  it("still rejects I don't know for English-to-Latin practice", () => {
    assert.equal(
      isNonAttempt("I don't know", {
        sourceText: "I do not know.",
        direction: "en-la",
      }),
      true,
    );
  });
});
