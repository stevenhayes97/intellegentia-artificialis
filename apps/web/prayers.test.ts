import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRAYERS, prayerById, prayerLabel } from "./src/prayers.ts";

describe("prayers", () => {
  it("lists common prayers with bilingual labels", () => {
    assert.equal(PRAYERS.length, 3);
    assert.deepEqual(
      PRAYERS.map((prayer) => prayer.id),
      ["pater-noster", "gloria-in-excelsis", "gloria-patri"],
    );

    const pater = prayerById("pater-noster");
    assert.ok(pater);
    assert.equal(prayerLabel(pater), "Pater noster (Our Father)");

    const gloria = prayerById("gloria-in-excelsis");
    assert.ok(gloria);
    assert.equal(prayerLabel(gloria), "Gloria in excelsis (Glory to God)");
    assert.match(gloria.latinText, /^Gloria in excelsis Deo/);

    const gloryBe = prayerById("gloria-patri");
    assert.ok(gloryBe);
    assert.equal(prayerLabel(gloryBe), "Gloria Patri (Glory be)");
    assert.match(gloryBe.latinText, /^Gloria Patri/);
    assert.match(gloryBe.englishText, /^Glory be to the Father/);
  });
});