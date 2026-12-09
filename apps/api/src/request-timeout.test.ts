import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readRequestTimeoutMs } from "./request-timeout.ts";

describe("readRequestTimeoutMs", () => {
  // Checks that the request timeout defaults to five minutes when REQUEST_TIMEOUT_MS is unset.
  // Magister calls can take minutes, so the default must be long enough that slow but valid requests are not cut off.
  it("defaults to five minutes", () => {
    assert.equal(readRequestTimeoutMs({}), 300_000);
  });

  // Checks that a valid REQUEST_TIMEOUT_MS within bounds is used as given.
  // Operators need to be able to tune the timeout for their host without a code change.
  it("accepts a custom value within bounds", () => {
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "240000" }), 240_000);
  });

  // Checks that values under one minute or not numbers fall back to the default.
  // A typo or a too-short value would make almost every tutor call time out.
  it("falls back to the default for values below one minute or not a number", () => {
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "1000" }), 300_000);
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "soon" }), 300_000);
  });

  // Checks that values above ten minutes are capped at ten minutes.
  // An unbounded timeout would let stuck requests hold server connections open indefinitely.
  it("caps values above ten minutes", () => {
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "9999999" }), 600_000);
  });
});
