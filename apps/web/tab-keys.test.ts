import assert from "node:assert/strict";
import { test } from "node:test";
import { tabIndexAfterKey } from "./src/tab-keys.ts";

test("arrow keys move one tab and wrap at both ends", () => {
  assert.equal(tabIndexAfterKey("ArrowRight", 0, 3), 1);
  assert.equal(tabIndexAfterKey("ArrowRight", 2, 3), 0);
  assert.equal(tabIndexAfterKey("ArrowLeft", 1, 3), 0);
  assert.equal(tabIndexAfterKey("ArrowLeft", 0, 3), 2);
});

test("Home and End go to the first and last tab; other keys are left alone", () => {
  assert.equal(tabIndexAfterKey("Home", 2, 3), 0);
  assert.equal(tabIndexAfterKey("End", 0, 3), 2);
  assert.equal(tabIndexAfterKey("Enter", 1, 3), undefined);
  assert.equal(tabIndexAfterKey("ArrowDown", 1, 3), undefined);
});
