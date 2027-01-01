import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextChicagoMidnight, onEachChicagoMidnight } from "./src/word-of-the-day.ts";

describe("nextChicagoMidnight", () => {
  // Checks that the next refresh time is the next midnight in Chicago, in summer time, in winter time, and across the November clock change.
  // The home page uses this to swap in the new word, and it must agree with the API's Chicago day boundary.
  it("is the next America/Chicago civil date, including daylight saving", () => {
    assert.equal(nextChicagoMidnight(new Date("2026-07-15T04:59:59.999Z")).toISOString(), "2026-07-15T05:00:00.000Z");
    assert.equal(nextChicagoMidnight(new Date("2026-01-14T23:00:00.000Z")).toISOString(), "2026-01-15T06:00:00.000Z");
    assert.equal(nextChicagoMidnight(new Date("2026-11-01T07:30:00.000Z")).toISOString(), "2026-11-02T06:00:00.000Z");
  });
});

describe("onEachChicagoMidnight", () => {
  // Checks that the daily words refresh at each Chicago midnight while the page stays open, and stop when it closes.
  it("runs at every midnight until stopped", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: new Date("2026-07-15T04:00:00.000Z") });
    const days: string[] = [];
    const stop = onEachChicagoMidnight((now) => days.push(now.toISOString()));
    t.mock.timers.tick(60 * 60 * 1000);
    t.mock.timers.tick(24 * 60 * 60 * 1000);
    assert.deepEqual(days, ["2026-07-15T05:00:00.000Z", "2026-07-16T05:00:00.000Z"]);
    stop();
    t.mock.timers.tick(48 * 60 * 60 * 1000);
    assert.equal(days.length, 2);
  });
});
