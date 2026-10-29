import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PLACEHOLDER_NOUNS, nextChicagoMidnight, wordOfTheDay } from "./src/word-of-the-day.ts";

describe("wordOfTheDay", () => {
  it("returns the same noun for one Chicago date", () => {
    const early = wordOfTheDay(new Date("2026-10-29T05:00:00.000Z"));
    const late = wordOfTheDay(new Date("2026-10-30T04:59:59.999Z"));

    assert.equal(early, late);
    assert.equal(early.nominative, "puella");
    assert.equal(early.genitive, "puellae");
    assert.equal(early.declension, "1st");
    assert.equal(early.definition, "girl");
  });

  it("changes across Chicago midnight when the day crosses a list boundary", () => {
    const summerBefore = wordOfTheDay(new Date("2026-07-15T04:59:59.999Z"));
    const summerAfter = wordOfTheDay(new Date("2026-07-15T05:00:00.000Z"));
    assert.notEqual(summerBefore.nominative, summerAfter.nominative);
    assert.equal(
      PLACEHOLDER_NOUNS.indexOf(summerAfter),
      (PLACEHOLDER_NOUNS.indexOf(summerBefore) + 1) % PLACEHOLDER_NOUNS.length,
    );

    const winterBefore = wordOfTheDay(new Date("2026-01-15T05:59:59.999Z"));
    const winterAfter = wordOfTheDay(new Date("2026-01-15T06:00:00.000Z"));
    assert.notEqual(winterBefore.nominative, winterAfter.nominative);
    assert.equal(
      PLACEHOLDER_NOUNS.indexOf(winterAfter),
      (PLACEHOLDER_NOUNS.indexOf(winterBefore) + 1) % PLACEHOLDER_NOUNS.length,
    );
  });

  it("schedules the next noun at the following Chicago midnight", () => {
    const before = new Date("2026-07-15T04:59:59.999Z");
    const midnight = nextChicagoMidnight(before);

    assert.equal(midnight.toISOString(), "2026-07-15T05:00:00.000Z");
    assert.notEqual(wordOfTheDay(before).nominative, wordOfTheDay(midnight).nominative);

    const winterEvening = new Date("2026-01-14T23:00:00.000Z");
    assert.equal(nextChicagoMidnight(winterEvening).toISOString(), "2026-01-15T06:00:00.000Z");

    const beforeFallback = new Date("2026-11-01T06:30:00.000Z");
    const afterFallback = new Date("2026-11-01T07:30:00.000Z");
    assert.equal(wordOfTheDay(beforeFallback), wordOfTheDay(afterFallback));
    assert.equal(nextChicagoMidnight(afterFallback).toISOString(), "2026-11-02T06:00:00.000Z");
  });
});
