import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readRequestTimeoutMs } from "./request-timeout.ts";

describe("readRequestTimeoutMs", () => {
  it("defaults to five minutes", () => {
    assert.equal(readRequestTimeoutMs({}), 300_000);
  });

  it("accepts a custom value within bounds", () => {
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "240000" }), 240_000);
  });

  it("clamps invalid values back to the default", () => {
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "1000" }), 300_000);
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "9999999" }), 600_000);
  });
});
