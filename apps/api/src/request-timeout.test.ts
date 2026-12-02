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

  it("falls back to the default for values below one minute or not a number", () => {
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "1000" }), 300_000);
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "soon" }), 300_000);
  });

  it("caps values above ten minutes", () => {
    assert.equal(readRequestTimeoutMs({ REQUEST_TIMEOUT_MS: "9999999" }), 600_000);
  });
});
