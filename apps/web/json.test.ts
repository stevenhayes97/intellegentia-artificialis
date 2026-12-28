import assert from "node:assert/strict";
import { test } from "node:test";
import { isRecord, nonBlankOrNull, numberOrNull, oneOf, readItems, stringItems, stringOrNull } from "./src/json.ts";

const JUNK = [null, undefined, "", "  ", 0, 7, true, [], ["a", 1], {}, { a: 1 }];

test("readers turn any malformed value into null or an empty list, and never throw", () => {
  for (const value of JUNK) {
    assert.equal(stringOrNull(value), typeof value === "string" ? value : null);
    assert.equal(numberOrNull(value), typeof value === "number" ? value : null);
    assert.equal(nonBlankOrNull(value), null);
    assert.equal(isRecord(value), typeof value === "object" && value !== null);
    if (!Array.isArray(value)) {
      assert.deepEqual(stringItems(value), []);
      assert.deepEqual(readItems(value, stringOrNull), []);
    }
  }
});

test("nonBlankOrNull keeps the text as sent, spaces included", () => {
  assert.equal(nonBlankOrNull(" amo "), " amo ");
});

test("oneOf accepts only the listed values", () => {
  const cases = new Set(["dative", "ablative"] as const);
  assert.equal(oneOf(cases, "dative"), "dative");
  for (const value of [...JUNK, "locative", "Dative"]) assert.equal(oneOf(cases, value), null);
});

test("lists keep their good items, in order, and drop the rest", () => {
  assert.deepEqual(stringItems(["a", 1, null, "", "b"]), ["a", "", "b"]);
  // 0 and "" are answers, not failures: only null drops an item.
  assert.deepEqual(readItems([1, "x", 0, null, 2], numberOrNull), [1, 0, 2]);
});
