// db-fix 0071: scan errors that /praetor found stay corrected.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadWord } from "./dictionary/word.ts";

const { edits }: { edits: [string, string, string][] } = JSON.parse(
  readFileSync(new URL("../db-fixes/0071-praetor-first-batch.json", import.meta.url), "utf8"),
);

describe("scan errors found by /praetor", () => {
  // Checks every corrected word on the page itself: a learner who reads "Abi, Indis me" learns a
  // word that does not exist, and an earlier fix that runs again could bring one back.
  it("stay corrected on the word page", () => {
    for (const [key, before, after] of edits) {
      const page = JSON.stringify(loadWord(key));
      assert.ok(!page.includes(before), `${key}: ${before}`);
      assert.ok(page.includes(after), `${key}: ${after}`);
    }
  });
});
