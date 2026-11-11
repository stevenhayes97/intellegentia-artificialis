import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { magisterModelSelection } from "./model-selection.ts";

describe("magisterModelSelection", () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it("defaults to grok-4.7 with fast mode via model params", () => {
    delete process.env.MAGISTER_MODEL;
    delete process.env.MAGISTER_FAST;
    assert.deepEqual(magisterModelSelection(), {
      id: "grok-4.7",
      params: [{ id: "fast", value: "true" }],
    });
  });

  it("strips a mistaken -fast model suffix and enables fast", () => {
    process.env.MAGISTER_MODEL = "grok-4.7-fast";
    assert.deepEqual(magisterModelSelection(), {
      id: "grok-4.7",
      params: [{ id: "fast", value: "true" }],
    });
  });

  it("honors MAGISTER_FAST=0", () => {
    delete process.env.MAGISTER_MODEL;
    process.env.MAGISTER_FAST = "0";
    assert.deepEqual(magisterModelSelection(), { id: "grok-4.7" });
  });
});
