import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isNonAttempt } from "./attempt.ts";

const forum = {
  sourceText: "The girl walks into the forum.",
  direction: "en-la" as const,
};

describe("isNonAttempt", () => {
  it("treats blanks and placeholder noise as non-attempts", () => {
    for (const studentTranslation of ["", "   ", "\n\t", "?", "???", "...", "…"]) {
      assert.equal(isNonAttempt(studentTranslation, forum), true, JSON.stringify(studentTranslation));
    }
  });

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
