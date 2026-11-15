import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tutorAsyncRequested } from "./tutor-async.ts";

describe("tutorAsyncRequested", () => {
  it("accepts common truthy header values", () => {
    assert.equal(tutorAsyncRequested({ headers: { "x-tutor-async": "1" } } as import("express").Request), true);
    assert.equal(tutorAsyncRequested({ headers: { "x-tutor-async": "true" } } as import("express").Request), true);
    assert.equal(tutorAsyncRequested({ headers: { "x-tutor-async": "yes" } } as import("express").Request), true);
  });

  it("rejects absent or false headers", () => {
    assert.equal(tutorAsyncRequested({ headers: {} } as import("express").Request), false);
    assert.equal(tutorAsyncRequested({ headers: { "x-tutor-async": "0" } } as import("express").Request), false);
  });
});