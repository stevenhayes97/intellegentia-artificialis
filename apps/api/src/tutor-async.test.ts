import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tutorAsyncRequested } from "./tutor-async.ts";

describe("tutorAsyncRequested", () => {
  // Checks that the x-tutor-async header turns on async mode for the values 1, true and yes.
  // Async mode lets mobile browsers poll for a slow Magister reply instead of holding one long request that the phone may drop.
  it("accepts common truthy header values", () => {
    assert.equal(tutorAsyncRequested({ headers: { "x-tutor-async": "1" } } as import("express").Request), true);
    assert.equal(tutorAsyncRequested({ headers: { "x-tutor-async": "true" } } as import("express").Request), true);
    assert.equal(tutorAsyncRequested({ headers: { "x-tutor-async": "yes" } } as import("express").Request), true);
  });

  // Checks that a missing header or the value 0 keeps the normal synchronous mode.
  // Clients that do not ask for async mode, such as the SDK example, must keep getting the result in a single response.
  it("rejects absent or false headers", () => {
    assert.equal(tutorAsyncRequested({ headers: {} } as import("express").Request), false);
    assert.equal(tutorAsyncRequested({ headers: { "x-tutor-async": "0" } } as import("express").Request), false);
  });
});
