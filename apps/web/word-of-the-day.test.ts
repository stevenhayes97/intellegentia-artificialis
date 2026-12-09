import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextChicagoMidnight } from "./src/word-of-the-day.ts";

describe("nextChicagoMidnight", () => {
  // Checks that the next refresh time is the next midnight in Chicago, in summer time, in winter time, and across the November clock change.
  // The home page uses this to swap in the new word, and it must agree with the API's Chicago day boundary.
  it("is the next America/Chicago civil date, including daylight saving", () => {
    assert.equal(
      nextChicagoMidnight(new Date("2026-07-15T04:59:59.999Z")).toISOString(),
      "2026-07-15T05:00:00.000Z",
    );
    assert.equal(
      nextChicagoMidnight(new Date("2026-01-14T23:00:00.000Z")).toISOString(),
      "2026-01-15T06:00:00.000Z",
    );
    assert.equal(
      nextChicagoMidnight(new Date("2026-11-01T07:30:00.000Z")).toISOString(),
      "2026-11-02T06:00:00.000Z",
    );
  });
});
