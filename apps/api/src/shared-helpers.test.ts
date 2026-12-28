import assert from "node:assert/strict";
import { test } from "node:test";
import { errorMessage, errorStatus, fail } from "./errors.ts";
import { reconcileVerdictWithScore, verdictFromScore } from "./grade-scale.ts";
import { asRecord, asString, firstString, stringItems } from "./json-values.ts";

test("fail carries the status its route answers with, 502 unless given", () => {
  assert.throws(() => fail("model down"), { message: "model down", status: 502 });
  assert.throws(() => fail("bad input", 400), { message: "bad input", status: 400 });
});

test("an error without a status reads as 500", () => {
  assert.equal(errorStatus(new Error("boom")), 500);
  assert.equal(errorStatus("boom"), 500);
  assert.equal(errorStatus(Object.assign(new Error("slow down"), { status: 429 })), 429);
  assert.equal(errorMessage("boom"), "boom");
});

test("JSON readers accept anything and never throw", () => {
  for (const value of [null, undefined, 3, true, "x"]) {
    assert.equal(asRecord(value), null);
    assert.deepEqual(stringItems(value), []);
  }
  assert.equal(asString(" amo "), "amo");
  assert.equal(asString(3), "");
  assert.equal(firstString(null, "  ", 4, " rex ", "lex"), "rex");
  assert.equal(firstString(undefined), "");
  assert.deepEqual(stringItems(["a", 1, null, "b"]), ["a", "b"]);
});

test("every score from 0 to 10 has one verdict", () => {
  const verdicts = Array.from({ length: 11 }, (_, score) => verdictFromScore(score));
  assert.deepEqual(verdicts, [
    ...Array<string>(4).fill("incorrect"),
    ...Array<string>(3).fill("partial"),
    ...Array<string>(2).fill("mostly_correct"),
    ...Array<string>(2).fill("correct"),
  ]);
});

test("the score decides a contradictory verdict, except when there was no attempt", () => {
  assert.equal(reconcileVerdictWithScore("correct", 2), "incorrect");
  assert.equal(reconcileVerdictWithScore("incorrect", 9), "correct");
  assert.equal(reconcileVerdictWithScore("needs_attempt", 0), "needs_attempt");
});
