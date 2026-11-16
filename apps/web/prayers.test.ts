import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRAYERS, prayerById, prayerLabel } from "./src/prayers.ts";

describe("prayers", () => {
  it("starts with Pater noster", () => {
    assert.equal(PRAYERS.length, 1);
    const pater = prayerById("pater-noster");
    assert.ok(pater);
    assert.equal(prayerLabel(pater), "Pater noster (Our Father)");
    assert.match(pater.latinText, /^Pater noster/);
    assert.match(pater.englishText, /^Our Father/);
  });
});